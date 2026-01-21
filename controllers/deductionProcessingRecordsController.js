const { executeQuery } = require('../config/database');
const { formatResponse } = require('../utils/helpers');

// Get all deduction processing records (for super admin/hub)
const getAllDeductionProcessingRecords = async (req, res) => {
    try {
        const {
            processing_status,
            institution_id,
            employee_id,
            start_date,
            end_date,
            limit = 50,
            page = 1
        } = req.query;

        // Build WHERE clause dynamically
        let whereClause = 'WHERE 1=1';
        const params = [];

        if (processing_status) {
            whereClause += ' AND dp.processing_status = ?';
            params.push(processing_status);
        }

        if (institution_id) {
            whereClause += ' AND dp.institution_id = ?';
            params.push(institution_id);
        }

        if (employee_id) {
            whereClause += ' AND dp.employee_id = ?';
            params.push(employee_id);
        }

        if (start_date) {
            whereClause += ' AND DATE(dp.processing_date) >= ?';
            params.push(start_date);
        }

        if (end_date) {
            whereClause += ' AND DATE(dp.processing_date) <= ?';
            params.push(end_date);
        }

        // Calculate offset for pagination
        const offset = (parseInt(page) - 1) * parseInt(limit);
        const limitInt = parseInt(limit);

        const query = `
            SELECT
                dp.id,
                dp.institution_id,
                dp.deduction_request_id,
                dp.payroll_period_id,
                dp.employee_id,
                dp.scheduled_amount,
                dp.actual_amount,
                dp.processing_status,
                dp.processing_date,
                dp.failure_reason,
                dp.created_at,
                dp.updated_at,
                dp.processed_by,
                dp.financial_institution,

                -- Employee information
                e.employee_number,
                CONCAT(e.first_name, ' ', COALESCE(e.middle_name, ''), ' ', e.last_name) as employee_name,
                e.email as employee_email,
                e.phone_number as employee_phone,

                -- Institution information
                i.institution_name,
                i.institution_code,
                i.institution_type,
                i.contact_email,

                -- Deduction request information
                dr.request_number,
                dr.deduction_type,
                dr.reason as deduction_reason,
                dr.external_reference,

                -- Requester institution information
                ri.institution_name as requester_name,
                ri.institution_code as requester_code,

                -- Financial institution information
                fi.institution_name as financial_institution_name,
                fi.institution_code as financial_institution_code,

                -- Payroll period information
                pp.period_name,
                pp.start_date as period_start,
                pp.end_date as period_end,
                pp.pay_date,

                -- Processed by user information
                CONCAT(u.first_name, ' ', u.last_name) as processed_by_name,
                u.username as processed_by_username

            FROM deduction_processing dp
            LEFT JOIN employees e ON dp.employee_id = e.id
            LEFT JOIN institutions i ON dp.institution_id = i.id
            LEFT JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
            LEFT JOIN institutions ri ON dr.institution_id = ri.id
            LEFT JOIN institutions fi ON dp.financial_institution = fi.id
            LEFT JOIN payroll_periods pp ON dp.payroll_period_id = pp.id
            LEFT JOIN users u ON dp.processed_by = u.id
            ${whereClause}
            ORDER BY dp.created_at DESC
            LIMIT ${limitInt} OFFSET ${offset}
        `;

        const records = await executeQuery(query, params);

        // Get total count for pagination
        const countQuery = `
            SELECT COUNT(*) as total
            FROM deduction_processing dp
            LEFT JOIN employees e ON dp.employee_id = e.id
            LEFT JOIN institutions i ON dp.institution_id = i.id
            LEFT JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
            ${whereClause}
        `;
        const countResult = await executeQuery(countQuery, params);
        const total = countResult[0].total;
        const pages = Math.ceil(total / parseInt(limit));

        // Get summary statistics
        const summaryQuery = `
            SELECT
                COUNT(*) as total_records,
                COUNT(CASE WHEN dp.processing_status = 'PENDING' THEN 1 END) as pending_records,
                COUNT(CASE WHEN dp.processing_status = 'APPROVED' THEN 1 END) as approved_records,
                COUNT(CASE WHEN dp.processing_status = 'PROCESSED' THEN 1 END) as processed_records,
                COUNT(CASE WHEN dp.processing_status = 'FAILED' THEN 1 END) as failed_records,
                COUNT(CASE WHEN dp.processing_status = 'CANCELLED' THEN 1 END) as cancelled_records,
                SUM(dp.scheduled_amount) as total_scheduled_amount,
                SUM(dp.actual_amount) as total_actual_amount,
                COUNT(DISTINCT dp.institution_id) as total_institutions,
                COUNT(DISTINCT dp.employee_id) as total_employees
            FROM deduction_processing dp
            ${whereClause}
        `;

        const summaryResult = await executeQuery(summaryQuery, params);
        const summary = summaryResult[0];

        res.json(formatResponse(true, 'Deduction processing records retrieved successfully', {
            records: records.map(record => ({
                id: record.id,
                institution_id: record.institution_id,
                deduction_request_id: record.deduction_request_id,
                payroll_period_id: record.payroll_period_id,
                employee_id: record.employee_id,
                scheduled_amount: parseFloat(record.scheduled_amount || 0),
                actual_amount: parseFloat(record.actual_amount || 0),
                processing_status: record.processing_status,
                processing_date: record.processing_date,
                failure_reason: record.failure_reason,
                created_at: record.created_at,
                updated_at: record.updated_at,
                financial_institution: record.financial_institution,

                employee: {
                    employee_number: record.employee_number,
                    name: record.employee_name,
                    email: record.employee_email,
                    phone: record.employee_phone
                },

                institution: {
                    name: record.institution_name,
                    code: record.institution_code,
                    type: record.institution_type,
                    contact_email: record.contact_email
                },

                deduction_request: {
                    request_number: record.request_number,
                    deduction_type: record.deduction_type,
                    reason: record.deduction_reason,
                    external_reference: record.external_reference
                },

                requester: {
                    name: record.requester_name,
                    code: record.requester_code
                },

                financial_institution_details: {
                    name: record.financial_institution_name,
                    code: record.financial_institution_code
                },

                payroll_period: {
                    period_name: record.period_name,
                    start_date: record.period_start,
                    end_date: record.period_end,
                    pay_date: record.pay_date
                },

                processed_by: {
                    name: record.processed_by_name,
                    username: record.processed_by_username
                }
            })),

            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: total,
                pages: pages,
                has_next: parseInt(page) < pages,
                has_prev: parseInt(page) > 1
            },

            summary: {
                total_records: summary.total_records,
                pending_records: summary.pending_records,
                approved_records: summary.approved_records,
                processed_records: summary.processed_records,
                failed_records: summary.failed_records,
                cancelled_records: summary.cancelled_records,
                total_scheduled_amount: parseFloat(summary.total_scheduled_amount || 0),
                total_actual_amount: parseFloat(summary.total_actual_amount || 0),
                total_institutions: summary.total_institutions,
                total_employees: summary.total_employees
            },

            filters: {
                processing_status: processing_status,
                institution_id: institution_id,
                employee_id: employee_id,
                start_date: start_date,
                end_date: end_date,
                available_statuses: ['PENDING', 'APPROVED', 'PROCESSED', 'FAILED', 'CANCELLED']
            }
        }));

    } catch (error) {
        console.error('Get all deduction processing records error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve deduction processing records', null, [error.message]));
    }
};

// Get deduction processing records for institution (institution-specific)
const getInstitutionDeductionProcessingRecords = async (req, res) => {
    try {
        const institutionId = req.user.institution_id;
        const {
            processing_status,
            employee_id,
            start_date,
            end_date,
            limit = 50,
            page = 1
        } = req.query;

        // Build WHERE clause dynamically (always filter by institution)
        let whereClause = 'WHERE dp.institution_id = ?';
        const params = [institutionId];

        if (processing_status) {
            whereClause += ' AND dp.processing_status = ?';
            params.push(processing_status);
        }

        if (employee_id) {
            whereClause += ' AND dp.employee_id = ?';
            params.push(employee_id);
        }

        if (start_date) {
            whereClause += ' AND DATE(dp.processing_date) >= ?';
            params.push(start_date);
        }

        if (end_date) {
            whereClause += ' AND DATE(dp.processing_date) <= ?';
            params.push(end_date);
        }

        // Calculate offset for pagination
        const offset = (parseInt(page) - 1) * parseInt(limit);
        const limitInt = parseInt(limit);

        const query = `
            SELECT
                dp.id,
                dp.deduction_request_id,
                dp.payroll_period_id,
                dp.employee_id,
                dp.scheduled_amount,
                dp.actual_amount,
                dp.processing_status,
                dp.processing_date,
                dp.failure_reason,
                dp.created_at,
                dp.updated_at,
                dp.financial_institution,

                -- Employee information
                e.employee_number,
                CONCAT(e.first_name, ' ', COALESCE(e.middle_name, ''), ' ', e.last_name) as employee_name,
                e.email as employee_email,
                e.basic_salary,

                -- Deduction request information
                dr.request_number,
                dr.deduction_type,
                dr.reason as deduction_reason,
                dr.external_reference,
                dr.amount as original_request_amount,

                -- Requester institution information
                ri.institution_name as requester_name,
                ri.institution_code as requester_code,

                -- Financial institution information
                fi.institution_name as financial_institution_name,
                fi.institution_code as financial_institution_code,

                -- Payroll period information
                pp.period_name,
                pp.start_date as period_start,
                pp.end_date as period_end,
                pp.pay_date,
                pp.status as period_status

            FROM deduction_processing dp
            LEFT JOIN employees e ON dp.employee_id = e.id
            LEFT JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
            LEFT JOIN institutions ri ON dr.institution_id = ri.id
            LEFT JOIN institutions fi ON dp.financial_institution = fi.id
            LEFT JOIN payroll_periods pp ON dp.payroll_period_id = pp.id
            ${whereClause}
            ORDER BY dp.created_at DESC
            LIMIT ${limitInt} OFFSET ${offset}
        `;

        const records = await executeQuery(query, params);

        // Get total count for pagination
        const countQuery = `
            SELECT COUNT(*) as total
            FROM deduction_processing dp
            ${whereClause}
        `;
        const countResult = await executeQuery(countQuery, params);
        const total = countResult[0].total;
        const pages = Math.ceil(total / parseInt(limit));

        // Get summary statistics for this institution
        const summaryQuery = `
            SELECT
                COUNT(*) as total_records,
                COUNT(CASE WHEN dp.processing_status = 'PENDING' THEN 1 END) as pending_records,
                COUNT(CASE WHEN dp.processing_status = 'APPROVED' THEN 1 END) as approved_records,
                COUNT(CASE WHEN dp.processing_status = 'PROCESSED' THEN 1 END) as processed_records,
                COUNT(CASE WHEN dp.processing_status = 'FAILED' THEN 1 END) as failed_records,
                COUNT(CASE WHEN dp.processing_status = 'CANCELLED' THEN 1 END) as cancelled_records,
                SUM(dp.scheduled_amount) as total_scheduled_amount,
                SUM(dp.actual_amount) as total_actual_amount,
                COUNT(DISTINCT dp.employee_id) as total_employees,
                COUNT(DISTINCT dr.institution_id) as total_requesters
            FROM deduction_processing dp
            LEFT JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
            ${whereClause}
        `;

        const summaryResult = await executeQuery(summaryQuery, params);
        const summary = summaryResult[0];

        res.json(formatResponse(true, 'Institution deduction processing records retrieved successfully', {
            records: records.map(record => ({
                id: record.id,
                deduction_request_id: record.deduction_request_id,
                payroll_period_id: record.payroll_period_id,
                employee_id: record.employee_id,
                scheduled_amount: parseFloat(record.scheduled_amount || 0),
                actual_amount: parseFloat(record.actual_amount || 0),
                processing_status: record.processing_status,
                processing_date: record.processing_date,
                failure_reason: record.failure_reason,
                created_at: record.created_at,
                updated_at: record.updated_at,
                financial_institution: record.financial_institution,

                employee: {
                    employee_number: record.employee_number,
                    name: record.employee_name,
                    email: record.employee_email,
                    basic_salary: parseFloat(record.basic_salary || 0)
                },

                deduction_request: {
                    request_number: record.request_number,
                    deduction_type: record.deduction_type,
                    reason: record.deduction_reason,
                    external_reference: record.external_reference,
                    original_amount: parseFloat(record.original_request_amount || 0)
                },

                requester: {
                    name: record.requester_name,
                    code: record.requester_code
                },

                financial_institution_details: {
                    name: record.financial_institution_name,
                    code: record.financial_institution_code
                },

                payroll_period: {
                    period_name: record.period_name,
                    start_date: record.period_start,
                    end_date: record.period_end,
                    pay_date: record.pay_date,
                    status: record.period_status
                }
            })),

            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: total,
                pages: pages,
                has_next: parseInt(page) < pages,
                has_prev: parseInt(page) > 1
            },

            summary: {
                total_records: summary.total_records,
                pending_records: summary.pending_records,
                approved_records: summary.approved_records,
                processed_records: summary.processed_records,
                failed_records: summary.failed_records,
                cancelled_records: summary.cancelled_records,
                total_scheduled_amount: parseFloat(summary.total_scheduled_amount || 0),
                total_actual_amount: parseFloat(summary.total_actual_amount || 0),
                total_employees: summary.total_employees,
                total_requesters: summary.total_requesters
            },

            filters: {
                processing_status: processing_status,
                employee_id: employee_id,
                start_date: start_date,
                end_date: end_date,
                available_statuses: ['PENDING', 'APPROVED', 'PROCESSED', 'FAILED', 'CANCELLED']
            }
        }));

    } catch (error) {
        console.error('Get institution deduction processing records error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve institution deduction processing records', null, [error.message]));
    }
};

// Get deduction processing records for SACCO/Financial Institution (requester-specific)
const getFinancialInstitutionDeductionProcessingRecords = async (req, res) => {
    try {
        const institutionId = req.user.institution_id;
        const {
            processing_status,
            employee_id,
            employer_institution_id,
            start_date,
            end_date,
            limit = 50,
            page = 1
        } = req.query;

        // Build WHERE clause dynamically (filter by financial institution)
        let whereClause = 'WHERE dp.financial_institution = ?';
        const params = [institutionId];

        if (processing_status) {
            whereClause += ' AND dp.processing_status = ?';
            params.push(processing_status);
        }

        if (employee_id) {
            whereClause += ' AND dp.employee_id = ?';
            params.push(employee_id);
        }

        if (employer_institution_id) {
            whereClause += ' AND dp.institution_id = ?';
            params.push(employer_institution_id);
        }

        if (start_date) {
            whereClause += ' AND DATE(dp.processing_date) >= ?';
            params.push(start_date);
        }

        if (end_date) {
            whereClause += ' AND DATE(dp.processing_date) <= ?';
            params.push(end_date);
        }

        // Calculate offset for pagination
        const offset = (parseInt(page) - 1) * parseInt(limit);
        const limitInt = parseInt(limit);

        const query = `
            SELECT
                dp.id,
                dp.institution_id,
                dp.deduction_request_id,
                dp.payroll_period_id,
                dp.employee_id,
                dp.scheduled_amount,
                dp.actual_amount,
                dp.processing_status,
                dp.processing_date,
                dp.failure_reason,
                dp.created_at,
                dp.updated_at,
                dp.financial_institution,

                -- Employee information
                e.employee_number,
                CONCAT(e.first_name, ' ', COALESCE(e.middle_name, ''), ' ', e.last_name) as employee_name,
                e.email as employee_email,
                e.phone_number as employee_phone,

                -- Employer institution information
                i.institution_name as employer_name,
                i.institution_code as employer_code,
                i.institution_type as employer_type,
                i.contact_email as employer_contact_email,

                -- Deduction request information
                dr.request_number,
                dr.deduction_type,
                dr.reason as deduction_reason,
                dr.external_reference,
                dr.amount as original_request_amount,

                -- Payroll period information
                pp.period_name,
                pp.start_date as period_start,
                pp.end_date as period_end,
                pp.pay_date,
                pp.status as period_status

            FROM deduction_processing dp
            LEFT JOIN employees e ON dp.employee_id = e.id
            LEFT JOIN institutions i ON dp.institution_id = i.id
            LEFT JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
            LEFT JOIN payroll_periods pp ON dp.payroll_period_id = pp.id
            ${whereClause}
            ORDER BY dp.created_at DESC
            LIMIT ${limitInt} OFFSET ${offset}
        `;

        const records = await executeQuery(query, params);

        // Get total count for pagination
        const countQuery = `
            SELECT COUNT(*) as total
            FROM deduction_processing dp
            ${whereClause}
        `;
        const countResult = await executeQuery(countQuery, params);
        const total = countResult[0].total;
        const pages = Math.ceil(total / parseInt(limit));

        // Get summary statistics for this financial institution
        const summaryQuery = `
            SELECT
                COUNT(*) as total_records,
                COUNT(CASE WHEN dp.processing_status = 'PENDING' THEN 1 END) as pending_records,
                COUNT(CASE WHEN dp.processing_status = 'APPROVED' THEN 1 END) as approved_records,
                COUNT(CASE WHEN dp.processing_status = 'PROCESSED' THEN 1 END) as processed_records,
                COUNT(CASE WHEN dp.processing_status = 'FAILED' THEN 1 END) as failed_records,
                COUNT(CASE WHEN dp.processing_status = 'CANCELLED' THEN 1 END) as cancelled_records,
                SUM(dp.scheduled_amount) as total_scheduled_amount,
                SUM(dp.actual_amount) as total_actual_amount,
                COUNT(DISTINCT dp.institution_id) as total_employers,
                COUNT(DISTINCT dp.employee_id) as total_employees
            FROM deduction_processing dp
            ${whereClause}
        `;

        const summaryResult = await executeQuery(summaryQuery, params);
        const summary = summaryResult[0];

        res.json(formatResponse(true, 'Financial institution deduction processing records retrieved successfully', {
            records: records.map(record => ({
                id: record.id,
                institution_id: record.institution_id,
                deduction_request_id: record.deduction_request_id,
                payroll_period_id: record.payroll_period_id,
                employee_id: record.employee_id,
                scheduled_amount: parseFloat(record.scheduled_amount || 0),
                actual_amount: parseFloat(record.actual_amount || 0),
                processing_status: record.processing_status,
                processing_date: record.processing_date,
                failure_reason: record.failure_reason,
                created_at: record.created_at,
                updated_at: record.updated_at,
                financial_institution: record.financial_institution,

                employee: {
                    employee_number: record.employee_number,
                    name: record.employee_name,
                    email: record.employee_email,
                    phone: record.employee_phone
                },

                employer: {
                    name: record.employer_name,
                    code: record.employer_code,
                    type: record.employer_type,
                    contact_email: record.employer_contact_email
                },

                deduction_request: {
                    request_number: record.request_number,
                    deduction_type: record.deduction_type,
                    reason: record.deduction_reason,
                    external_reference: record.external_reference,
                    original_amount: parseFloat(record.original_request_amount || 0)
                },

                payroll_period: {
                    period_name: record.period_name,
                    start_date: record.period_start,
                    end_date: record.period_end,
                    pay_date: record.pay_date,
                    status: record.period_status
                }
            })),

            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: total,
                pages: pages,
                has_next: parseInt(page) < pages,
                has_prev: parseInt(page) > 1
            },

            summary: {
                total_records: summary.total_records,
                pending_records: summary.pending_records,
                approved_records: summary.approved_records,
                processed_records: summary.processed_records,
                failed_records: summary.failed_records,
                cancelled_records: summary.cancelled_records,
                total_scheduled_amount: parseFloat(summary.total_scheduled_amount || 0),
                total_actual_amount: parseFloat(summary.total_actual_amount || 0),
                total_employers: summary.total_employers,
                total_employees: summary.total_employees
            },

            filters: {
                processing_status: processing_status,
                employee_id: employee_id,
                employer_institution_id: employer_institution_id,
                start_date: start_date,
                end_date: end_date,
                available_statuses: ['PENDING', 'APPROVED', 'PROCESSED', 'FAILED', 'CANCELLED']
            }
        }));

    } catch (error) {
        console.error('Get financial institution deduction processing records error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve financial institution deduction processing records', null, [error.message]));
    }
};

module.exports = {
    getAllDeductionProcessingRecords,
    getInstitutionDeductionProcessingRecords,
    getFinancialInstitutionDeductionProcessingRecords
};