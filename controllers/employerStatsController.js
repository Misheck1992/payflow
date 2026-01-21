const { executeQuery } = require('../config/database');
const { formatResponse } = require('../utils/helpers');
const Batch = require('../models/Batch');

// Get comprehensive employer dashboard statistics
const getEmployerDashboardStats = async (req, res) => {
    try {
        const { institution_id } = req.user;
        console.log(`📊 Fetching employer dashboard statistics for institution: ${institution_id}`);

        // Get current active batch
        const activeBatch = await Batch.getActiveBatch();
        const currentBatchCode = activeBatch ? activeBatch.batch_code : null;

        // Execute all statistics queries in parallel for better performance
        const [
            employeeStats,
            deductionFileStats,
            deductionRequestStats,
            batchProcessingStats,
            departmentStats,
            positionStats,
            paymentStats,
            recentActivity,
            financialSummary
        ] = await Promise.all([
            getEmployeeStatistics(institution_id),
            getDeductionFileStatistics(institution_id, currentBatchCode),
            getDeductionRequestStatistics(institution_id),
            getBatchProcessingStatistics(institution_id, currentBatchCode),
            getDepartmentStatistics(institution_id),
            getPositionStatistics(institution_id),
            getPaymentStatistics(institution_id, currentBatchCode),
            getRecentActivityStatistics(institution_id),
            getFinancialSummaryStatistics(institution_id, currentBatchCode)
        ]);

        const employerStats = {
            overview: {
                current_batch: currentBatchCode,
                total_employees: employeeStats.total,
                active_employees: employeeStats.active,
                total_deduction_files: deductionFileStats.total,
                pending_approval_files: deductionFileStats.pending_approval,
                total_deduction_requests: deductionRequestStats.total_for_employer,
                total_departments: departmentStats.total,
                total_positions: positionStats.total
            },

            employees: employeeStats,

            deduction_files: {
                ...deductionFileStats,
                approval_rate: deductionFileStats.total > 0
                    ? ((deductionFileStats.approved / deductionFileStats.total) * 100).toFixed(2) + '%'
                    : '0%'
            },

            deduction_requests: deductionRequestStats,

            batch_processing: batchProcessingStats,

            departments: departmentStats,

            positions: positionStats,

            payments: paymentStats,

            recent_activity: recentActivity,

            financial_summary: financialSummary
        };

        res.json(formatResponse(true, 'Employer dashboard statistics retrieved successfully', employerStats));

    } catch (error) {
        console.error('Get employer dashboard stats error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve employer dashboard statistics', null, [error.message]));
    }
};

// Get employee statistics for employer
const getEmployeeStatistics = async (employerInstitutionId) => {
    const query = `
        SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN employment_status = 'ACTIVE' THEN 1 END) as active,
            COUNT(CASE WHEN employment_status = 'INACTIVE' THEN 1 END) as inactive,
            COUNT(DISTINCT department_id) as departments_with_employees,
            COUNT(DISTINCT position_id) as positions_with_employees,
            AVG(CAST(basic_salary AS DECIMAL(15,2))) as average_salary,
            SUM(CAST(basic_salary AS DECIMAL(15,2))) as total_payroll
        FROM employees
        WHERE institution_id = ?
    `;

    const results = await executeQuery(query, [employerInstitutionId]);
    return {
        ...results[0],
        terminated: 0,
        average_salary: parseFloat(results[0].average_salary || 0),
        total_payroll: parseFloat(results[0].total_payroll || 0)
    };
};

// Get deduction file statistics for employer
const getDeductionFileStatistics = async (employerInstitutionId, currentBatchCode) => {
    const query = `
        SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN approved_by IS NULL OR approved_by = '' THEN 1 END) as pending_approval,
            COUNT(CASE WHEN approved_by IS NOT NULL AND approved_by != '' AND approved_on IS NOT NULL THEN 1 END) as approved,
            COUNT(CASE WHEN approved_by IS NOT NULL AND approved_by != '' AND approved_on IS NULL THEN 1 END) as rejected,
            COUNT(CASE WHEN batch_code = ? THEN 1 END) as current_batch_files,
            SUM(CASE WHEN approved_by IS NULL OR approved_by = '' THEN total_invoice ELSE 0 END) as pending_approval_value,
            SUM(CASE WHEN approved_by IS NOT NULL AND approved_by != '' AND approved_on IS NOT NULL THEN total_invoice ELSE 0 END) as approved_value,
            SUM(total_invoice) as total_value
        FROM deduction_files
        WHERE institution_id = ?
    `;

    const results = await executeQuery(query, [currentBatchCode, employerInstitutionId]);
    return {
        ...results[0],
        pending_approval_value: parseFloat(results[0].pending_approval_value || 0),
        approved_value: parseFloat(results[0].approved_value || 0),
        total_value: parseFloat(results[0].total_value || 0)
    };
};

// Get deduction request statistics for employer
const getDeductionRequestStatistics = async (employerInstitutionId) => {
    const queries = [
        // Requests for employer's employees
        `SELECT
            COUNT(*) as total_for_employer,
            COUNT(CASE WHEN request_status = 'PENDING' THEN 1 END) as pending_for_employer,
            COUNT(CASE WHEN request_status = 'APPROVED' THEN 1 END) as approved_for_employer,
            COUNT(CASE WHEN request_status = 'REJECTED' THEN 1 END) as rejected_for_employer,
            COUNT(CASE WHEN request_status = 'APPROVED' AND remaining_installments > 0 THEN 1 END) as active_for_employer,
            SUM(CASE WHEN request_status = 'APPROVED' THEN amount ELSE 0 END) as total_amount_for_employer,
            COUNT(DISTINCT institution_id) as unique_saccos_requesting,
            COUNT(DISTINCT employee_id) as employees_with_requests
        FROM deduction_requests
        WHERE employer_institution_id = ?`,

        // Breakdown by SACCO
        `SELECT
            dr.institution_id as sacco_id,
            i.institution_name as sacco_name,
            COUNT(*) as requests_count,
            SUM(CASE WHEN dr.request_status = 'APPROVED' THEN dr.amount ELSE 0 END) as approved_amount
        FROM deduction_requests dr
        LEFT JOIN institutions i ON dr.institution_id = i.id
        WHERE dr.employer_institution_id = ?
        GROUP BY dr.institution_id, i.institution_name
        ORDER BY requests_count DESC
        LIMIT 10`
    ];

    const [employerStats, saccoBreakdown] = await Promise.all([
        executeQuery(queries[0], [employerInstitutionId]),
        executeQuery(queries[1], [employerInstitutionId])
    ]);

    return {
        ...employerStats[0],
        total_amount_for_employer: parseFloat(employerStats[0].total_amount_for_employer || 0),
        sacco_breakdown: saccoBreakdown.map(sacco => ({
            ...sacco,
            approved_amount: parseFloat(sacco.approved_amount || 0)
        }))
    };
};

// Get batch processing statistics for employer
const getBatchProcessingStatistics = async (employerInstitutionId, currentBatchCode) => {
    const query = `
        SELECT
            COUNT(*) as total_processing_records,
            COUNT(CASE WHEN dp.batch_code = ? THEN 1 END) as current_batch_records,
            SUM(dp.scheduled_amount) as total_scheduled_amount,
            SUM(CASE WHEN dp.batch_code = ? THEN dp.scheduled_amount ELSE 0 END) as current_batch_amount,
            SUM(dp.actual_amount) as total_actual_amount,
            COUNT(CASE WHEN dp.processing_status = 'PENDING' THEN 1 END) as pending_processing,
            COUNT(CASE WHEN dp.processing_status = 'APPROVED' THEN 1 END) as approved_processing,
            COUNT(CASE WHEN dp.processing_status = 'PROCESSED' THEN 1 END) as processed_records,
            COUNT(CASE WHEN dp.processing_status = 'FAILED' THEN 1 END) as failed_processing,
            COUNT(DISTINCT dr.institution_id) as saccos_in_processing
        FROM deduction_processing dp
        INNER JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
        WHERE dr.employer_institution_id = ?
    `;

    const results = await executeQuery(query, [currentBatchCode, currentBatchCode, employerInstitutionId]);
    return {
        current_batch_code: currentBatchCode,
        ...results[0],
        total_scheduled_amount: parseFloat(results[0].total_scheduled_amount || 0),
        current_batch_amount: parseFloat(results[0].current_batch_amount || 0),
        total_actual_amount: parseFloat(results[0].total_actual_amount || 0)
    };
};

// Get department statistics for employer
const getDepartmentStatistics = async (employerInstitutionId) => {
    const query = `
        SELECT
            COUNT(DISTINCT d.id) as total,
            COUNT(DISTINCT d.id) as active,
            0 as inactive,
            COUNT(e.id) as total_employees_in_departments,
            COUNT(CASE WHEN e.employment_status = 'ACTIVE' THEN e.id END) as active_employees_in_departments
        FROM departments d
        LEFT JOIN employees e ON d.id = e.department_id AND e.institution_id = d.institution_id
        WHERE d.institution_id = ?
    `;

    const results = await executeQuery(query, [employerInstitutionId]);
    return results[0];
};

// Get position statistics for employer
const getPositionStatistics = async (employerInstitutionId) => {
    const query = `
        SELECT
            COUNT(DISTINCT p.id) as total,
            COUNT(DISTINCT p.id) as active,
            0 as inactive,
            COUNT(e.id) as total_employees_in_positions,
            COUNT(CASE WHEN e.employment_status = 'ACTIVE' THEN e.id END) as active_employees_in_positions
        FROM positions p
        LEFT JOIN employees e ON p.id = e.position_id AND e.institution_id = p.institution_id
        WHERE p.institution_id = ?
    `;

    const results = await executeQuery(query, [employerInstitutionId]);
    return results[0];
};

// Get payment statistics for employer
const getPaymentStatistics = async (employerInstitutionId, currentBatchCode) => {
    const query = `
        SELECT
            COUNT(*) as total_payment_files,
            COUNT(CASE WHEN batch_no = ? THEN 1 END) as current_batch_payment_files,
            COUNT(DISTINCT sacco_institution_id) as saccos_paid,
            SUM(total_amount) as total_amount_paid,
            SUM(CASE WHEN batch_no = ? THEN total_amount ELSE 0 END) as current_batch_amount_paid,
            AVG(total_amount) as average_payment_amount
        FROM employer_payments
        WHERE employer_institution_id = ? OR employer_institution_id IS NULL
    `;

    const results = await executeQuery(query, [currentBatchCode, currentBatchCode, employerInstitutionId]);
    return {
        ...results[0],
        total_amount_paid: parseFloat(results[0].total_amount_paid || 0),
        current_batch_amount_paid: parseFloat(results[0].current_batch_amount_paid || 0),
        average_payment_amount: parseFloat(results[0].average_payment_amount || 0)
    };
};

// Get recent activity statistics for employer
const getRecentActivityStatistics = async (employerInstitutionId) => {
    const queries = [
        // Recent file uploads (last 7 days)
        `SELECT COUNT(*) as recent_file_uploads
        FROM deduction_files
        WHERE institution_id = ? AND created_on >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,

        // Recent file approvals (last 7 days)
        `SELECT COUNT(*) as recent_file_approvals
        FROM deduction_files
        WHERE institution_id = ? AND approved_on >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,

        // Recent deduction requests for employees (last 7 days)
        `SELECT COUNT(*) as recent_deduction_requests
        FROM deduction_requests
        WHERE employer_institution_id = ? AND requested_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,

        // Recent employee additions (last 30 days)
        `SELECT COUNT(*) as recent_employees
        FROM employees
        WHERE institution_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)`,

        // Recent processing records (last 7 days)
        `SELECT COUNT(*) as recent_processing_records
        FROM deduction_processing dp
        INNER JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
        WHERE dr.employer_institution_id = ? AND dp.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`
    ];

    const [recentUploads, recentApprovals, recentRequests, recentEmployees, recentProcessing] = await Promise.all([
        executeQuery(queries[0], [employerInstitutionId]),
        executeQuery(queries[1], [employerInstitutionId]),
        executeQuery(queries[2], [employerInstitutionId]),
        executeQuery(queries[3], [employerInstitutionId]),
        executeQuery(queries[4], [employerInstitutionId])
    ]);

    return {
        file_uploads_last_7_days: recentUploads[0].recent_file_uploads,
        file_approvals_last_7_days: recentApprovals[0].recent_file_approvals,
        deduction_requests_last_7_days: recentRequests[0].recent_deduction_requests,
        employees_added_last_30_days: recentEmployees[0].recent_employees,
        processing_records_last_7_days: recentProcessing[0].recent_processing_records
    };
};

// Get financial summary statistics for employer
const getFinancialSummaryStatistics = async (employerInstitutionId, currentBatchCode) => {
    const queries = [
        // File upload values
        `SELECT
            SUM(CASE WHEN approved_by IS NOT NULL AND approved_by != '' AND approved_on IS NOT NULL THEN total_invoice ELSE 0 END) as approved_file_value,
            SUM(CASE WHEN approved_by IS NULL OR approved_by = '' THEN total_invoice ELSE 0 END) as pending_file_value,
            SUM(total_invoice) as total_file_value
        FROM deduction_files
        WHERE institution_id = ?`,

        // Deduction request values
        `SELECT
            SUM(CASE WHEN request_status = 'APPROVED' THEN amount ELSE 0 END) as approved_request_value,
            SUM(CASE WHEN request_status = 'PENDING' THEN amount ELSE 0 END) as pending_request_value
        FROM deduction_requests
        WHERE employer_institution_id = ?`,

        // Processing values
        `SELECT
            SUM(dp.scheduled_amount) as total_scheduled_value,
            SUM(dp.actual_amount) as total_actual_value,
            SUM(CASE WHEN dp.batch_code = ? THEN dp.scheduled_amount ELSE 0 END) as current_batch_scheduled_value,
            SUM(CASE WHEN dp.batch_code = ? THEN dp.actual_amount ELSE 0 END) as current_batch_actual_value
        FROM deduction_processing dp
        INNER JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
        WHERE dr.employer_institution_id = ?`,

        // Payment values
        `SELECT
            SUM(total_amount) as total_payments_value,
            SUM(CASE WHEN batch_no = ? THEN total_amount ELSE 0 END) as current_batch_payments_value
        FROM employer_payments
        WHERE employer_institution_id = ? OR employer_institution_id IS NULL`
    ];

    const [fileValues, requestValues, processingValues, paymentValues] = await Promise.all([
        executeQuery(queries[0], [employerInstitutionId]),
        executeQuery(queries[1], [employerInstitutionId]),
        executeQuery(queries[2], [currentBatchCode, currentBatchCode, employerInstitutionId]),
        executeQuery(queries[3], [currentBatchCode, employerInstitutionId])
    ]);

    return {
        approved_file_value: parseFloat(fileValues[0].approved_file_value || 0),
        pending_file_value: parseFloat(fileValues[0].pending_file_value || 0),
        total_file_value: parseFloat(fileValues[0].total_file_value || 0),
        approved_request_value: parseFloat(requestValues[0].approved_request_value || 0),
        pending_request_value: parseFloat(requestValues[0].pending_request_value || 0),
        total_scheduled_value: parseFloat(processingValues[0].total_scheduled_value || 0),
        total_actual_value: parseFloat(processingValues[0].total_actual_value || 0),
        current_batch_scheduled_value: parseFloat(processingValues[0].current_batch_scheduled_value || 0),
        current_batch_actual_value: parseFloat(processingValues[0].current_batch_actual_value || 0),
        total_payments_value: parseFloat(paymentValues[0].total_payments_value || 0),
        current_batch_payments_value: parseFloat(paymentValues[0].current_batch_payments_value || 0)
    };
};

// Get employer performance by batches
const getEmployerPerformanceByBatches = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const { limit = 10 } = req.query;
        const limitValue = parseInt(limit);

        const query = `
            SELECT
                dp.batch_code,
                COUNT(dp.id) as total_records,
                SUM(dp.scheduled_amount) as total_scheduled,
                SUM(dp.actual_amount) as total_actual,
                COUNT(CASE WHEN dp.processing_status = 'PROCESSED' THEN 1 END) as processed_count,
                COUNT(CASE WHEN dp.processing_status = 'FAILED' THEN 1 END) as failed_count,
                COUNT(DISTINCT dr.institution_id) as saccos_count,
                COUNT(DISTINCT dr.employee_id) as employees_count,
                MIN(dp.created_at) as batch_start_date,
                MAX(dp.updated_at) as batch_last_update
            FROM deduction_processing dp
            INNER JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
            WHERE dr.employer_institution_id = ?
            GROUP BY dp.batch_code
            ORDER BY dp.batch_code DESC
            LIMIT ${limitValue}
        `;

        const results = await executeQuery(query, [institution_id]);

        const batchPerformance = results.map(batch => ({
            ...batch,
            total_scheduled: parseFloat(batch.total_scheduled || 0),
            total_actual: parseFloat(batch.total_actual || 0),
            success_rate: batch.total_records > 0
                ? ((batch.processed_count / batch.total_records) * 100).toFixed(2) + '%'
                : '0%',
            amount_variance: parseFloat(batch.total_actual || 0) - parseFloat(batch.total_scheduled || 0)
        }));

        res.json(formatResponse(true, 'Employer batch performance retrieved successfully', {
            batches: batchPerformance,
            summary: {
                total_batches_analyzed: results.length,
                average_records_per_batch: results.length > 0
                    ? Math.round(results.reduce((sum, b) => sum + (b.total_records || 0), 0) / results.length)
                    : 0
            }
        }));

    } catch (error) {
        console.error('Get employer batch performance error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve employer batch performance', null, [error.message]));
    }
};

module.exports = {
    getEmployerDashboardStats,
    getEmployerPerformanceByBatches
};