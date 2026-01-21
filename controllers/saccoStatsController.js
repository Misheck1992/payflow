const { executeQuery } = require('../config/database');
const { formatResponse } = require('../utils/helpers');
const Batch = require('../models/Batch');

// Get comprehensive SACCO dashboard statistics
const getSaccoDashboardStats = async (req, res) => {
    try {
        const { institution_id } = req.user;
        console.log(`📊 Fetching SACCO dashboard statistics for institution: ${institution_id}`);

        // Get current active batch
        const activeBatch = await Batch.getActiveBatch();
        const currentBatchCode = activeBatch ? activeBatch.batch_code : null;

        // Execute all statistics queries in parallel for better performance
        const [
            employerPaymentStats,
            deductionRequestStats,
            employeeStats,
            batchProcessingStats,
            paymentFileStats,
            recentActivity,
            financialSummary
        ] = await Promise.all([
            getEmployerPaymentStatistics(institution_id, currentBatchCode),
            getDeductionRequestStatistics(institution_id),
            getEmployeeStatistics(institution_id),
            getBatchProcessingStatistics(institution_id, currentBatchCode),
            getPaymentFileStatistics(institution_id),
            getRecentActivityStatistics(institution_id),
            getFinancialSummaryStatistics(institution_id, currentBatchCode)
        ]);

        const saccoStats = {
            overview: {
                current_batch: currentBatchCode,
                total_employer_payments: employerPaymentStats.total_files,
                current_batch_payments: employerPaymentStats.current_batch_files,
                total_deduction_requests: deductionRequestStats.total,
                active_employees: employeeStats.active,
                total_amount_received: employerPaymentStats.total_amount
            },

            employer_payments: employerPaymentStats,

            deduction_requests: {
                ...deductionRequestStats,
                approval_rate: deductionRequestStats.total > 0
                    ? ((deductionRequestStats.approved / deductionRequestStats.total) * 100).toFixed(2) + '%'
                    : '0%'
            },

            employees: employeeStats,

            batch_processing: batchProcessingStats,

            payment_files: paymentFileStats,

            recent_activity: recentActivity,

            financial_summary: financialSummary
        };

        res.json(formatResponse(true, 'SACCO dashboard statistics retrieved successfully', saccoStats));

    } catch (error) {
        console.error('Get SACCO dashboard stats error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve SACCO dashboard statistics', null, [error.message]));
    }
};

// Get employer payment statistics for SACCO
const getEmployerPaymentStatistics = async (saccoInstitutionId, currentBatchCode) => {
    const query = `
        SELECT
            COUNT(*) as total_files,
            COUNT(CASE WHEN batch_no = ? THEN 1 END) as current_batch_files,
            COUNT(DISTINCT employer_institution_id) as unique_employers,
            SUM(total_amount) as total_amount,
            SUM(CASE WHEN batch_no = ? THEN total_amount ELSE 0 END) as current_batch_amount,
            AVG(total_amount) as average_payment_amount
        FROM employer_payments
        WHERE sacco_institution_id = ?
    `;

    const results = await executeQuery(query, [currentBatchCode, currentBatchCode, saccoInstitutionId]);
    return {
        ...results[0],
        total_amount: parseFloat(results[0].total_amount || 0),
        current_batch_amount: parseFloat(results[0].current_batch_amount || 0),
        average_payment_amount: parseFloat(results[0].average_payment_amount || 0)
    };
};

// Get deduction request statistics for SACCO
const getDeductionRequestStatistics = async (saccoInstitutionId) => {
    const query = `
        SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN request_status = 'PENDING' THEN 1 END) as pending,
            COUNT(CASE WHEN request_status = 'APPROVED' THEN 1 END) as approved,
            COUNT(CASE WHEN request_status = 'REJECTED' THEN 1 END) as rejected,
            COUNT(CASE WHEN request_status = 'CANCELLED' THEN 1 END) as cancelled,
            COUNT(CASE WHEN request_status = 'APPROVED' AND remaining_installments > 0 THEN 1 END) as active_approved,
            SUM(CASE WHEN request_status = 'APPROVED' THEN amount ELSE 0 END) as total_amount,
            COUNT(DISTINCT employer_institution_id) as unique_employers,
            COUNT(DISTINCT employee_id) as unique_employees
        FROM deduction_requests
        WHERE institution_id = ?
    `;

    const results = await executeQuery(query, [saccoInstitutionId]);
    return {
        ...results[0],
        total_amount: parseFloat(results[0].total_amount || 0)
    };
};

// Get employee statistics for SACCO's deduction requests
const getEmployeeStatistics = async (saccoInstitutionId) => {
    const query = `
        SELECT
            COUNT(DISTINCT dr.employee_id) as total_employees_with_requests,
            COUNT(DISTINCT CASE WHEN dr.request_status = 'APPROVED' THEN dr.employee_id END) as employees_with_approved_requests,
            COUNT(DISTINCT CASE WHEN dr.request_status = 'PENDING' THEN dr.employee_id END) as employees_with_pending_requests,
            COUNT(DISTINCT dr.employer_institution_id) as employer_institutions_served
        FROM deduction_requests dr
        WHERE dr.institution_id = ?
    `;

    const results = await executeQuery(query, [saccoInstitutionId]);
    return results[0];
};

// Get batch processing statistics for SACCO
const getBatchProcessingStatistics = async (saccoInstitutionId, currentBatchCode) => {
    const query = `
        SELECT
            COUNT(*) as total_processing_records,
            COUNT(CASE WHEN batch_code = ? THEN 1 END) as current_batch_records,
            SUM(scheduled_amount) as total_scheduled_amount,
            SUM(CASE WHEN batch_code = ? THEN scheduled_amount ELSE 0 END) as current_batch_amount,
            SUM(actual_amount) as total_actual_amount,
            COUNT(CASE WHEN processing_status = 'PENDING' THEN 1 END) as pending_processing,
            COUNT(CASE WHEN processing_status = 'APPROVED' THEN 1 END) as approved_processing,
            COUNT(CASE WHEN processing_status = 'PROCESSED' THEN 1 END) as processed_records,
            COUNT(CASE WHEN processing_status = 'FAILED' THEN 1 END) as failed_processing
        FROM deduction_processing dp
        INNER JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
        WHERE dr.institution_id = ?
    `;

    const results = await executeQuery(query, [currentBatchCode, currentBatchCode, saccoInstitutionId]);
    return {
        current_batch_code: currentBatchCode,
        ...results[0],
        total_scheduled_amount: parseFloat(results[0].total_scheduled_amount || 0),
        current_batch_amount: parseFloat(results[0].current_batch_amount || 0),
        total_actual_amount: parseFloat(results[0].total_actual_amount || 0)
    };
};

// Get payment file statistics for SACCO
const getPaymentFileStatistics = async (saccoInstitutionId) => {
    const query = `
        SELECT
            COUNT(*) as total_payment_files,
            COUNT(DISTINCT DATE(processed_on)) as payment_days,
            MIN(processed_on) as first_payment_date,
            MAX(processed_on) as latest_payment_date,
            COUNT(DISTINCT employer_institution_id) as employers_served
        FROM employer_payments
        WHERE sacco_institution_id = ?
    `;

    const results = await executeQuery(query, [saccoInstitutionId]);
    return results[0];
};

// Get recent activity statistics for SACCO
const getRecentActivityStatistics = async (saccoInstitutionId) => {
    const queries = [
        // Recent payment files (last 7 days)
        `SELECT COUNT(*) as recent_payment_files
        FROM employer_payments
        WHERE sacco_institution_id = ? AND processed_on >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,

        // Recent deduction requests (last 7 days)
        `SELECT COUNT(*) as recent_deduction_requests
        FROM deduction_requests
        WHERE institution_id = ? AND requested_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,

        // Recent approvals (last 7 days)
        `SELECT COUNT(*) as recent_approvals
        FROM deduction_requests
        WHERE institution_id = ? AND request_status = 'APPROVED' AND approved_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,

        // Recent processing records (last 7 days)
        `SELECT COUNT(*) as recent_processing_records
        FROM deduction_processing dp
        INNER JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
        WHERE dr.institution_id = ? AND dp.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`
    ];

    const [recentPaymentFiles, recentDeductionRequests, recentApprovals, recentProcessingRecords] = await Promise.all([
        executeQuery(queries[0], [saccoInstitutionId]),
        executeQuery(queries[1], [saccoInstitutionId]),
        executeQuery(queries[2], [saccoInstitutionId]),
        executeQuery(queries[3], [saccoInstitutionId])
    ]);

    return {
        payment_files_last_7_days: recentPaymentFiles[0].recent_payment_files,
        deduction_requests_last_7_days: recentDeductionRequests[0].recent_deduction_requests,
        approvals_last_7_days: recentApprovals[0].recent_approvals,
        processing_records_last_7_days: recentProcessingRecords[0].recent_processing_records
    };
};

// Get financial summary statistics for SACCO
const getFinancialSummaryStatistics = async (saccoInstitutionId, currentBatchCode) => {
    const queries = [
        // Total amounts from employer payments
        `SELECT
            SUM(total_amount) as total_payments_received,
            SUM(CASE WHEN batch_no = ? THEN total_amount ELSE 0 END) as current_batch_payments
        FROM employer_payments
        WHERE sacco_institution_id = ?`,

        // Total amounts from deduction requests
        `SELECT
            SUM(CASE WHEN request_status = 'APPROVED' THEN amount ELSE 0 END) as total_approved_amount,
            SUM(CASE WHEN request_status = 'PENDING' THEN amount ELSE 0 END) as total_pending_amount
        FROM deduction_requests
        WHERE institution_id = ?`,

        // Current batch processing amounts
        `SELECT
            SUM(scheduled_amount) as current_batch_scheduled,
            SUM(actual_amount) as current_batch_actual
        FROM deduction_processing dp
        INNER JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
        WHERE dr.institution_id = ? AND dp.batch_code = ?`
    ];

    const [paymentAmounts, requestAmounts, batchAmounts] = await Promise.all([
        executeQuery(queries[0], [currentBatchCode, saccoInstitutionId]),
        executeQuery(queries[1], [saccoInstitutionId]),
        executeQuery(queries[2], [saccoInstitutionId, currentBatchCode])
    ]);

    return {
        total_payments_received: parseFloat(paymentAmounts[0].total_payments_received || 0),
        current_batch_payments: parseFloat(paymentAmounts[0].current_batch_payments || 0),
        total_approved_amount: parseFloat(requestAmounts[0].total_approved_amount || 0),
        total_pending_amount: parseFloat(requestAmounts[0].total_pending_amount || 0),
        current_batch_scheduled: parseFloat(batchAmounts[0].current_batch_scheduled || 0),
        current_batch_actual: parseFloat(batchAmounts[0].current_batch_actual || 0)
    };
};

// Get SACCO performance by batches
const getSaccoPerformanceByBatches = async (req, res) => {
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
                COUNT(DISTINCT dr.employer_institution_id) as employers_count,
                MIN(dp.created_at) as batch_start_date,
                MAX(dp.updated_at) as batch_last_update
            FROM deduction_processing dp
            INNER JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
            WHERE dr.institution_id = ?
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

        res.json(formatResponse(true, 'SACCO batch performance retrieved successfully', {
            batches: batchPerformance,
            summary: {
                total_batches_analyzed: results.length,
                average_records_per_batch: results.length > 0
                    ? Math.round(results.reduce((sum, b) => sum + (b.total_records || 0), 0) / results.length)
                    : 0
            }
        }));

    } catch (error) {
        console.error('Get SACCO batch performance error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve SACCO batch performance', null, [error.message]));
    }
};

module.exports = {
    getSaccoDashboardStats,
    getSaccoPerformanceByBatches
};