const { executeQuery } = require('../config/database');
const { formatResponse } = require('../utils/helpers');
const Batch = require('../models/Batch');

// Get comprehensive hub dashboard statistics
const getHubDashboardStats = async (req, res) => {
    try {
        console.log('📊 Fetching hub dashboard statistics...');

        // Get current active batch
        const activeBatch = await Batch.getActiveBatch();
        const currentBatchCode = activeBatch ? activeBatch.batch_code : null;

        // Execute all statistics queries in parallel for better performance
        const [
            institutionStats,
            deductionFileStats,
            deductionRequestStats,
            employerPaymentStats,
            batchStats,
            userStats,
            employeeStats,
            recentActivity
        ] = await Promise.all([
            getInstitutionStatistics(),
            getDeductionFileStatistics(currentBatchCode),
            getDeductionRequestStatistics(),
            getEmployerPaymentStatistics(currentBatchCode),
            getBatchStatistics(currentBatchCode),
            getUserStatistics(),
            getEmployeeStatistics(),
            getRecentActivityStatistics()
        ]);

        const dashboardStats = {
            overview: {
                total_institutions: institutionStats.total,
                total_employers: institutionStats.employers,
                total_saccos: institutionStats.saccos,
                total_financial_institutions: institutionStats.financial_institutions,
                total_users: userStats.total,
                total_employees: employeeStats.total,
                current_batch: currentBatchCode
            },

            institutions: institutionStats,

            deduction_files: {
                ...deductionFileStats,
                approval_rate: deductionFileStats.total > 0
                    ? ((deductionFileStats.approved / deductionFileStats.total) * 100).toFixed(2) + '%'
                    : '0%'
            },

            deduction_requests: {
                ...deductionRequestStats,
                approval_rate: deductionRequestStats.total > 0
                    ? ((deductionRequestStats.approved / deductionRequestStats.total) * 100).toFixed(2) + '%'
                    : '0%'
            },

            employer_payments: employerPaymentStats,

            batch_processing: batchStats,

            users: userStats,

            employees: employeeStats,

            recent_activity: recentActivity,

            financial_summary: {
                total_deduction_value: deductionRequestStats.total_amount,
                current_batch_value: batchStats.current_batch_total,
                processed_payments_value: employerPaymentStats.total_amount,
                pending_approvals_value: deductionFileStats.pending_approval_value
            }
        };

        res.json(formatResponse(true, 'Hub dashboard statistics retrieved successfully', dashboardStats));

    } catch (error) {
        console.error('Get hub dashboard stats error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve hub dashboard statistics', null, [error.message]));
    }
};

// Get institution statistics
const getInstitutionStatistics = async () => {
    const query = `
        SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN institution_type = 'EMPLOYER' THEN 1 END) as employers,
            COUNT(CASE WHEN institution_type = 'SACCO' THEN 1 END) as saccos,
            COUNT(CASE WHEN institution_type = 'FINANCIAL_INSTITUTION' THEN 1 END) as financial_institutions,
            COUNT(CASE WHEN institution_type = 'HYBRID' THEN 1 END) as hybrid,
            COUNT(CASE WHEN status = 'ACTIVE' THEN 1 END) as active,
            COUNT(CASE WHEN status = 'INACTIVE' THEN 1 END) as inactive,
            COUNT(CASE WHEN status = 'SUSPENDED' THEN 1 END) as suspended
        FROM institutions
    `;

    const results = await executeQuery(query);
    return results[0];
};

// Get deduction file statistics
const getDeductionFileStatistics = async (currentBatchCode) => {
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
    `;

    const results = await executeQuery(query, [currentBatchCode]);
    return results[0];
};

// Get deduction request statistics
const getDeductionRequestStatistics = async () => {
    const query = `
        SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN request_status = 'PENDING' THEN 1 END) as pending,
            COUNT(CASE WHEN request_status = 'APPROVED' THEN 1 END) as approved,
            COUNT(CASE WHEN request_status = 'REJECTED' THEN 1 END) as rejected,
            COUNT(CASE WHEN request_status = 'CANCELLED' THEN 1 END) as cancelled,
            COUNT(CASE WHEN request_status = 'APPROVED' AND remaining_installments > 0 THEN 1 END) as active_approved,
            SUM(CASE WHEN request_status = 'APPROVED' THEN amount ELSE 0 END) as total_amount,
            COUNT(DISTINCT institution_id) as unique_requesters,
            COUNT(DISTINCT employer_institution_id) as unique_employers
        FROM deduction_requests
    `;

    const results = await executeQuery(query);
    return results[0];
};

// Get employer payment statistics
const getEmployerPaymentStatistics = async (currentBatchCode) => {
    const query = `
        SELECT
            COUNT(*) as total_files,
            COUNT(CASE WHEN batch_no = ? THEN 1 END) as current_batch_files,
            COUNT(DISTINCT sacco_institution_id) as unique_saccos,
            COUNT(DISTINCT employer_institution_id) as unique_employers,
            SUM(total_amount) as total_amount,
            SUM(CASE WHEN batch_no = ? THEN total_amount ELSE 0 END) as current_batch_amount,
            AVG(total_amount) as average_payment_amount
        FROM employer_payments
    `;

    const results = await executeQuery(query, [currentBatchCode, currentBatchCode]);
    return {
        ...results[0],
        total_amount: parseFloat(results[0].total_amount || 0),
        current_batch_amount: parseFloat(results[0].current_batch_amount || 0),
        average_payment_amount: parseFloat(results[0].average_payment_amount || 0)
    };
};

// Get batch processing statistics
const getBatchStatistics = async (currentBatchCode) => {
    const queries = [
        // Current batch deduction processing stats
        `SELECT
            COUNT(*) as current_batch_records,
            SUM(scheduled_amount) as current_batch_total,
            COUNT(CASE WHEN processing_status = 'PENDING' THEN 1 END) as pending_processing,
            COUNT(CASE WHEN processing_status = 'APPROVED' THEN 1 END) as approved_processing,
            COUNT(CASE WHEN processing_status = 'PROCESSED' THEN 1 END) as processed_records,
            COUNT(CASE WHEN processing_status = 'FAILED' THEN 1 END) as failed_processing
        FROM deduction_processing
        WHERE batch_code = ?`,

        // Total batch count
        `SELECT COUNT(*) as total_batches FROM batches`,

        // Recent batches info
        `SELECT
            batch_code,
            batch_status,
            batch_date
        FROM batches
        ORDER BY batch_date DESC
        LIMIT 5`
    ];

    const [currentBatchStats, totalBatches, recentBatches] = await Promise.all([
        executeQuery(queries[0], [currentBatchCode]),
        executeQuery(queries[1]),
        executeQuery(queries[2])
    ]);

    return {
        current_batch_code: currentBatchCode,
        ...currentBatchStats[0],
        current_batch_total: parseFloat(currentBatchStats[0].current_batch_total || 0),
        total_batches: totalBatches[0].total_batches,
        recent_batches: recentBatches
    };
};

// Get user statistics
const getUserStatistics = async () => {
    const query = `
        SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN status = 'ACTIVE' THEN 1 END) as active,
            COUNT(CASE WHEN status = 'INACTIVE' THEN 1 END) as inactive,
            COUNT(CASE WHEN is_super_admin = 1 THEN 1 END) as super_admins,
            COUNT(DISTINCT institution_id) as institutions_with_users
        FROM users
    `;

    const results = await executeQuery(query);
    return results[0];
};

// Get employee statistics
const getEmployeeStatistics = async () => {
    const query = `
        SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN employment_status = 'ACTIVE' THEN 1 END) as active,
            COUNT(CASE WHEN employment_status = 'INACTIVE' THEN 1 END) as inactive,
            COUNT(DISTINCT institution_id) as institutions_with_employees,
            COUNT(DISTINCT department_id) as total_departments,
            COUNT(DISTINCT position_id) as total_positions
        FROM employees
    `;

    const results = await executeQuery(query);
    return results[0];
};

// Get recent activity statistics
const getRecentActivityStatistics = async () => {
    const queries = [
        // Recent deduction files (last 7 days)
        `SELECT COUNT(*) as recent_files_uploaded
        FROM deduction_files
        WHERE created_on >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,

        // Recent approvals (last 7 days)
        `SELECT COUNT(*) as recent_approvals
        FROM deduction_files
        WHERE approved_on >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,

        // Recent user registrations (last 30 days)
        `SELECT COUNT(*) as recent_users
        FROM users
        WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)`,

        // Recent institution registrations (last 30 days)
        `SELECT COUNT(*) as recent_institutions
        FROM institutions
        WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)`
    ];

    const [recentFiles, recentApprovals, recentUsers, recentInstitutions] = await Promise.all([
        executeQuery(queries[0]),
        executeQuery(queries[1]),
        executeQuery(queries[2]),
        executeQuery(queries[3])
    ]);

    return {
        files_uploaded_last_7_days: recentFiles[0].recent_files_uploaded,
        approvals_last_7_days: recentApprovals[0].recent_approvals,
        users_registered_last_30_days: recentUsers[0].recent_users,
        institutions_registered_last_30_days: recentInstitutions[0].recent_institutions
    };
};

// Get detailed batch performance statistics
const getBatchPerformanceStats = async (req, res) => {
    try {
        const { limit = 10 } = req.query;
        const limitValue = parseInt(limit);

        const query = `
            SELECT
                b.batch_code,
                b.batch_status,
                b.batch_date,
                COALESCE(COUNT(dp.id), 0) as total_records,
                COALESCE(SUM(dp.scheduled_amount), 0) as total_amount,
                COALESCE(COUNT(CASE WHEN dp.processing_status = 'PROCESSED' THEN 1 END), 0) as processed_count,
                COALESCE(COUNT(CASE WHEN dp.processing_status = 'FAILED' THEN 1 END), 0) as failed_count,
                COALESCE(COUNT(ep.employer_payment_id), 0) as sacco_files_generated,
                COALESCE(SUM(ep.total_amount), 0) as sacco_payments_total
            FROM batches b
            LEFT JOIN deduction_processing dp ON CONVERT(b.batch_code USING utf8mb4) COLLATE utf8mb4_unicode_ci = CONVERT(dp.batch_code USING utf8mb4) COLLATE utf8mb4_unicode_ci
            LEFT JOIN employer_payments ep ON CONVERT(b.batch_code USING utf8mb4) COLLATE utf8mb4_unicode_ci = CONVERT(ep.batch_no USING utf8mb4) COLLATE utf8mb4_unicode_ci
            GROUP BY b.batch_id, b.batch_code, b.batch_status, b.batch_date
            ORDER BY b.batch_date DESC
            LIMIT ${limitValue}
        `;

        const results = await executeQuery(query);

        const batchPerformance = results.map(batch => ({
            ...batch,
            total_amount: parseFloat(batch.total_amount || 0),
            sacco_payments_total: parseFloat(batch.sacco_payments_total || 0),
            success_rate: batch.total_records > 0
                ? ((batch.processed_count / batch.total_records) * 100).toFixed(2) + '%'
                : '0%'
        }));

        res.json(formatResponse(true, 'Batch performance statistics retrieved successfully', {
            batches: batchPerformance,
            summary: {
                total_batches_analyzed: results.length,
                average_records_per_batch: results.length > 0
                    ? Math.round(results.reduce((sum, b) => sum + (b.total_records || 0), 0) / results.length)
                    : 0
            }
        }));

    } catch (error) {
        console.error('Get batch performance stats error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve batch performance statistics', null, [error.message]));
    }
};

module.exports = {
    getHubDashboardStats,
    getBatchPerformanceStats
};