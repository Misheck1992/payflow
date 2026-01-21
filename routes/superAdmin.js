const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { superAdminValidation, superAdminDeductionValidation, handleValidationErrors } = require('../middleware/validation');
const { executeQuery } = require('../config/database');
const { formatResponse } = require('../utils/helpers');
const {
    createInstitution,
    createInstitutionAdmin,
    getAllInstitutions,
    getInstitutionDetails,
    updateInstitution,
    deleteInstitution,
    getInstitutionUsers,
    getInstitutionRoles,
    createInstitutionUser,
    updateInstitutionUser,
    deleteInstitutionUser,
    resetUserPassword,
    toggleUserStatus
} = require('../controllers/superAdminController');

const {
    getAllDeductionFiles,
    getDeductionFileDetails,
    approveDeductionFile,
    rejectDeductionFile,
    getDeductionFilesDashboard
} = require('../controllers/superAdminDeductionController');

// Middleware to check super admin access
const requireSuperAdmin = (req, res, next) => {
    if (!req.user.is_super_admin) {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Super admin privileges required.',
            timestamp: new Date().toISOString()
        });
    }
    next();
};

// Apply authentication and super admin check to all routes
router.use(authenticate);
router.use(requireSuperAdmin);

// Institution Management Routes
router.post('/institutions', 
    superAdminValidation.createInstitution,
    handleValidationErrors,
    createInstitution
);

router.get('/institutions', getAllInstitutions);

router.get('/institutions/:id', getInstitutionDetails);

router.put('/institutions/:id',
    superAdminValidation.updateInstitution,
    handleValidationErrors,
    updateInstitution
);

router.delete('/institutions/:id', deleteInstitution);

// Institution User Management Routes
router.get('/institutions/:institution_id/users', getInstitutionUsers);

router.post('/institutions/:institution_id/users',
    superAdminValidation.createInstitutionUser,
    handleValidationErrors,
    createInstitutionUser
);

router.put('/institutions/:institution_id/users/:user_id',
    superAdminValidation.updateInstitutionUser,
    handleValidationErrors,
    updateInstitutionUser
);

router.delete('/institutions/:institution_id/users/:user_id', deleteInstitutionUser);

router.post('/institutions/:institution_id/users/:user_id/reset-password', resetUserPassword);

router.post('/institutions/:institution_id/users/:user_id/toggle-status', toggleUserStatus);

// Institution Role Management Routes
router.get('/institutions/:institution_id/roles', getInstitutionRoles);

// Institution Admin Management Routes (Legacy - kept for compatibility)
router.post('/institutions/:institution_id/admin',
    superAdminValidation.createInstitutionAdmin,
    handleValidationErrors,
    createInstitutionAdmin
);

// System Statistics Route
router.get('/dashboard/stats', async (req, res) => {
    try {

        // Get system-wide statistics
        const statsQuery = `
            SELECT 
                COUNT(CASE WHEN i.institution_type = 'EMPLOYER' THEN 1 END) as total_employers,
                COUNT(CASE WHEN i.institution_type = 'SACCO' THEN 1 END) as total_saccos,
                COUNT(CASE WHEN i.institution_type = 'FINANCIAL_INSTITUTION' THEN 1 END) as total_financial_institutions,
                COUNT(CASE WHEN i.institution_type = 'HYBRID' THEN 1 END) as total_hybrid,
                COUNT(CASE WHEN i.status = 'ACTIVE' THEN 1 END) as active_institutions,
                COUNT(CASE WHEN i.status = 'PENDING' THEN 1 END) as pending_institutions,
                COUNT(CASE WHEN i.status = 'SUSPENDED' THEN 1 END) as suspended_institutions
            FROM institutions i
            WHERE i.institution_type != 'HUB'
        `;

        const userStatsQuery = `
            SELECT 
                COUNT(u.id) as total_users,
                COUNT(CASE WHEN u.status = 'ACTIVE' THEN 1 END) as active_users,
                COUNT(CASE WHEN u.status = 'SUSPENDED' THEN 1 END) as suspended_users
            FROM users u
            JOIN institutions i ON u.institution_id = i.id
            WHERE i.institution_type != 'HUB'
        `;

        const employeeStatsQuery = `
            SELECT
                COUNT(e.id) as total_employees
            FROM employees e
            JOIN institutions i ON e.institution_id = i.id
            WHERE i.institution_type != 'HUB'
        `;

        const deductionStatsQuery = `
            SELECT
                COUNT(dr.id) as total_deduction_requests,
                COUNT(CASE WHEN dr.request_status = 'APPROVED' THEN 1 END) as approved_requests,
                COUNT(CASE WHEN dr.request_status = 'PENDING' THEN 1 END) as pending_requests,
                SUM(CASE WHEN dr.request_status = 'APPROVED' THEN dr.amount ELSE 0 END) as total_approved_amount
            FROM deduction_requests dr
        `;

        const [institutionStats, userStats, employeeStats, deductionStats] = await Promise.all([
            executeQuery(statsQuery),
            executeQuery(userStatsQuery),
            executeQuery(employeeStatsQuery),
            executeQuery(deductionStatsQuery)
        ]);

        // Get recent activities
        const recentActivitiesQuery = `
            SELECT 
                'institution' as type,
                i.institution_name as title,
                CONCAT('New ', i.institution_type, ' institution created') as description,
                i.created_at as timestamp
            FROM institutions i
            WHERE i.institution_type != 'HUB'
            ORDER BY i.created_at DESC
            LIMIT 10
        `;

        const recentActivities = await executeQuery(recentActivitiesQuery);

        const dashboardData = {
            institutions: institutionStats[0],
            users: userStats[0],
            employees: employeeStats[0],
            deductions: deductionStats[0],
            recent_activities: recentActivities
        };

        res.json(
            formatResponse(true, 'Dashboard statistics retrieved successfully', dashboardData)
        );

    } catch (error) {
        console.error('Dashboard stats error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to get dashboard statistics', null, [error.message])
        );
    }
});

// System Health Check
router.get('/system/health', async (req, res) => {
    try {

        // Check database connection
        await executeQuery('SELECT 1');

        // Get system info
        const systemInfo = {
            status: 'healthy',
            timestamp: new Date().toISOString(),
            database: 'connected',
            version: process.env.APP_VERSION || '1.0.0',
            node_version: process.version,
            uptime: process.uptime()
        };

        res.json(
            formatResponse(true, 'System is healthy', systemInfo)
        );

    } catch (error) {
        console.error('Health check error:', error);
        res.status(500).json(
            formatResponse(false, 'System health check failed', null, [error.message])
        );
    }
});

// Deduction File Management Routes
router.get('/deduction-files', getAllDeductionFiles);
router.get('/deduction-files/dashboard', getDeductionFilesDashboard);
router.get('/deduction-files/:file_id', getDeductionFileDetails);
router.post('/deduction-files/:file_id/approve', superAdminDeductionValidation.approve, handleValidationErrors, approveDeductionFile);
router.post('/deduction-files/:file_id/reject', superAdminDeductionValidation.reject, handleValidationErrors, rejectDeductionFile);

// Debug endpoint to check deduction requests
router.get('/debug/deduction-requests', async (req, res) => {
    try {
        const query = `
            SELECT
                dr.request_number,
                dr.request_status,
                e.employee_number,
                CONCAT(e.first_name, ' ', e.last_name) as employee_name,
                dr.amount,
                dr.institution_id,
                dr.employer_institution_id
            FROM deduction_requests dr
            LEFT JOIN employees e ON dr.employee_id = e.id
            ORDER BY dr.created_at DESC
            LIMIT 20
        `;
        const results = await executeQuery(query);

        res.json(formatResponse(true, 'Debug: Deduction requests retrieved', {
            count: results.length,
            requests: results
        }));
    } catch (error) {
        res.status(500).json(formatResponse(false, 'Debug query failed', null, [error.message]));
    }
});

// Debug endpoint to check table structures
router.get('/debug/table-structure', async (req, res) => {
    try {
        const deductionProcessingStructure = await executeQuery('DESCRIBE deduction_processing');
        const deductionFilesStructure = await executeQuery('DESCRIBE deduction_files');

        res.json(formatResponse(true, 'Debug: Table structures retrieved', {
            deduction_processing: deductionProcessingStructure,
            deduction_files: deductionFilesStructure
        }));
    } catch (error) {
        res.status(500).json(formatResponse(false, 'Debug table structure failed', null, [error.message]));
    }
});

// Migration endpoint to create deduction_processing table
router.post('/debug/migrate-deduction-processing', async (req, res) => {
    try {
        const fs = require('fs');
        const path = require('path');

        const migrationPath = path.join(__dirname, '../migrations/create_deduction_processing_table.sql');
        const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

        // Split SQL into individual statements
        const statements = migrationSQL.split(';').filter(stmt => stmt.trim().length > 0);

        const results = [];
        for (let statement of statements) {
            if (statement.trim()) {
                try {
                    await executeQuery(statement);
                    results.push({ statement: statement.substring(0, 100) + '...', status: 'success' });
                } catch (error) {
                    if (error.message.includes('Duplicate key name') || error.message.includes('already exists')) {
                        results.push({ statement: statement.substring(0, 100) + '...', status: 'already_exists' });
                    } else {
                        results.push({ statement: statement.substring(0, 100) + '...', status: 'error', error: error.message });
                    }
                }
            }
        }

        res.json(formatResponse(true, 'Migration completed', {
            migration_results: results
        }));
    } catch (error) {
        res.status(500).json(formatResponse(false, 'Migration failed', null, [error.message]));
    }
});

// Get all system settings
router.get('/system/settings', async (req, res) => {
    try {
        const query = `
            SELECT
                s.id,
                s.institution_id,
                s.setting_key,
                s.setting_value,
                s.setting_type,
                s.description,
                s.is_encrypted,
                s.created_at,
                s.updated_at,
                CONCAT(u.first_name, ' ', u.last_name) as updated_by_name,
                i.institution_name
            FROM system_settings s
            LEFT JOIN users u ON s.updated_by = u.id
            LEFT JOIN institutions i ON s.institution_id = i.id
            ORDER BY
                CASE WHEN s.institution_id IS NULL THEN 0 ELSE 1 END,
                s.setting_key
        `;

        const settings = await executeQuery(query);

        // Group settings by global vs institution-specific
        const globalSettings = settings.filter(s => s.institution_id === null);
        const institutionSettings = settings.filter(s => s.institution_id !== null);

        res.json(formatResponse(true, 'System settings retrieved successfully', {
            global_settings: globalSettings.map(s => ({
                id: s.id,
                key: s.setting_key,
                value: s.setting_value,
                type: s.setting_type,
                description: s.description,
                is_encrypted: Boolean(s.is_encrypted),
                created_at: s.created_at,
                updated_at: s.updated_at,
                updated_by: s.updated_by_name
            })),
            institution_settings: institutionSettings.map(s => ({
                id: s.id,
                institution_id: s.institution_id,
                institution_name: s.institution_name,
                key: s.setting_key,
                value: s.setting_value,
                type: s.setting_type,
                description: s.description,
                is_encrypted: Boolean(s.is_encrypted),
                created_at: s.created_at,
                updated_at: s.updated_at,
                updated_by: s.updated_by_name
            })),
            summary: {
                total_settings: settings.length,
                global_settings: globalSettings.length,
                institution_settings: institutionSettings.length
            }
        }));

    } catch (error) {
        console.error('Get system settings error:', error);
        res.status(500).json(formatResponse(false, 'Failed to get system settings', null, [error.message]));
    }
});

// Get a specific system setting
router.get('/system/settings/:key', async (req, res) => {
    try {
        const { key } = req.params;
        const { institution_id } = req.query;

        let query = `
            SELECT
                s.id,
                s.institution_id,
                s.setting_key,
                s.setting_value,
                s.setting_type,
                s.description,
                s.is_encrypted,
                s.created_at,
                s.updated_at,
                CONCAT(u.first_name, ' ', u.last_name) as updated_by_name,
                i.institution_name
            FROM system_settings s
            LEFT JOIN users u ON s.updated_by = u.id
            LEFT JOIN institutions i ON s.institution_id = i.id
            WHERE s.setting_key = ?
        `;

        const params = [key];

        if (institution_id) {
            query += ' AND s.institution_id = ?';
            params.push(institution_id);
        } else {
            query += ' AND s.institution_id IS NULL';
        }

        const results = await executeQuery(query, params);

        if (results.length === 0) {
            return res.status(404).json(formatResponse(false, 'Setting not found'));
        }

        const setting = results[0];

        res.json(formatResponse(true, 'Setting retrieved successfully', {
            id: setting.id,
            institution_id: setting.institution_id,
            institution_name: setting.institution_name,
            key: setting.setting_key,
            value: setting.setting_value,
            type: setting.setting_type,
            description: setting.description,
            is_encrypted: Boolean(setting.is_encrypted),
            created_at: setting.created_at,
            updated_at: setting.updated_at,
            updated_by: setting.updated_by_name
        }));

    } catch (error) {
        console.error('Get system setting error:', error);
        res.status(500).json(formatResponse(false, 'Failed to get system setting', null, [error.message]));
    }
});

// Create or update a system setting
router.post('/system/settings', async (req, res) => {
    try {
        const {
            institution_id = null,
            setting_key,
            setting_value,
            setting_type = 'string',
            description = '',
            is_encrypted = false
        } = req.body;

        if (!setting_key || setting_value === undefined) {
            return res.status(400).json(formatResponse(false, 'setting_key and setting_value are required'));
        }

        // Check if setting already exists
        let existingQuery = `
            SELECT id FROM system_settings
            WHERE setting_key = ?
        `;
        const existingParams = [setting_key];

        if (institution_id) {
            existingQuery += ' AND institution_id = ?';
            existingParams.push(institution_id);
        } else {
            existingQuery += ' AND institution_id IS NULL';
        }

        const existing = await executeQuery(existingQuery, existingParams);

        if (existing.length > 0) {
            // Update existing setting
            const updateQuery = `
                UPDATE system_settings
                SET setting_value = ?, setting_type = ?, description = ?,
                    is_encrypted = ?, updated_by = ?, updated_at = NOW()
                WHERE id = ?
            `;
            await executeQuery(updateQuery, [
                setting_value.toString(),
                setting_type,
                description,
                is_encrypted ? 1 : 0,
                req.user.id,
                existing[0].id
            ]);

            res.json(formatResponse(true, 'System setting updated successfully', {
                action: 'updated',
                setting_key,
                setting_value,
                institution_id
            }));
        } else {
            // Create new setting
            const insertQuery = `
                INSERT INTO system_settings (
                    institution_id, setting_key, setting_value, setting_type,
                    description, is_encrypted, updated_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
            `;
            await executeQuery(insertQuery, [
                institution_id,
                setting_key,
                setting_value.toString(),
                setting_type,
                description,
                is_encrypted ? 1 : 0,
                req.user.id
            ]);

            res.json(formatResponse(true, 'System setting created successfully', {
                action: 'created',
                setting_key,
                setting_value,
                institution_id
            }));
        }

    } catch (error) {
        console.error('Create/update system setting error:', error);
        res.status(500).json(formatResponse(false, 'Failed to save system setting', null, [error.message]));
    }
});

// Delete a system setting
router.delete('/system/settings/:id', async (req, res) => {
    try {
        const { id } = req.params;

        // Check if setting exists
        const checkQuery = `
            SELECT setting_key, institution_id FROM system_settings WHERE id = ?
        `;
        const existing = await executeQuery(checkQuery, [id]);

        if (existing.length === 0) {
            return res.status(404).json(formatResponse(false, 'Setting not found'));
        }

        // Delete the setting
        const deleteQuery = `DELETE FROM system_settings WHERE id = ?`;
        await executeQuery(deleteQuery, [id]);

        res.json(formatResponse(true, 'System setting deleted successfully', {
            id,
            setting_key: existing[0].setting_key,
            institution_id: existing[0].institution_id
        }));

    } catch (error) {
        console.error('Delete system setting error:', error);
        res.status(500).json(formatResponse(false, 'Failed to delete system setting', null, [error.message]));
    }
});

// Initialize system settings for payment cut-off (Legacy endpoint - now using POST /system/settings)
router.post('/system/init-payment-cutoff', async (req, res) => {
    try {
        const { cutoff_day = 20 } = req.body;

        // Validate cutoff_day
        if (cutoff_day < 1 || cutoff_day > 28) {
            return res.status(400).json(formatResponse(false, 'Cut-off day must be between 1 and 28'));
        }

        // Use the new settings endpoint logic
        const settingData = {
            setting_key: 'payment_cutoff_day',
            setting_value: cutoff_day.toString(),
            setting_type: 'number',
            description: 'Day of the month for payment processing cut-off (1-28)'
        };

        // Check if setting already exists
        const existingQuery = `
            SELECT id FROM system_settings
            WHERE setting_key = 'payment_cutoff_day'
            AND institution_id IS NULL
        `;
        const existing = await executeQuery(existingQuery);

        if (existing.length > 0) {
            // Update existing setting
            const updateQuery = `
                UPDATE system_settings
                SET setting_value = ?, updated_by = ?, updated_at = NOW()
                WHERE setting_key = 'payment_cutoff_day'
                AND institution_id IS NULL
            `;
            await executeQuery(updateQuery, [cutoff_day.toString(), req.user.id]);
        } else {
            // Create new setting
            const insertQuery = `
                INSERT INTO system_settings (
                    institution_id, setting_key, setting_value, setting_type,
                    description, updated_by
                ) VALUES (NULL, ?, ?, ?, ?, ?)
            `;
            await executeQuery(insertQuery, [
                'payment_cutoff_day',
                cutoff_day.toString(),
                'number',
                'Day of the month for payment processing cut-off (1-28)',
                req.user.id
            ]);
        }

        res.json(formatResponse(true, 'Payment cut-off day setting initialized', {
            cutoff_day: cutoff_day,
            description: `Deductions will be processed for requests made before the ${cutoff_day}th of each month`
        }));

    } catch (error) {
        console.error('Initialize payment cut-off error:', error);
        res.status(500).json(formatResponse(false, 'Failed to initialize payment cut-off', null, [error.message]));
    }
});

// Hub Monitoring: Get all scheduled deduction files for all institutions
router.get('/scheduled-deductions/monitor', async (req, res) => {
    try {
        const {
            status = 'Active',
            payment_period,
            institution_id,
            limit = 50,
            page = 1
        } = req.query;

        // Build WHERE clause dynamically
        let whereClause = 'WHERE 1=1';
        const params = [];

        if (status && status !== 'all') {
            whereClause += ' AND sd.status = ?';
            params.push(status);
        }

        if (payment_period) {
            whereClause += ' AND sd.payment_period = ?';
            params.push(payment_period);
        }

        if (institution_id) {
            whereClause += ' AND sd.institution = ?';
            params.push(institution_id);
        }

        // Calculate offset for pagination
        const offset = (parseInt(page) - 1) * parseInt(limit);
        const limitInt = parseInt(limit);

        const query = `
            SELECT
                sd.scheduled_deduction_id,
                sd.institution,
                sd.file_name,
                sd.payment_period,
                sd.status,
                sd.generated_on,
                i.institution_name,
                i.institution_code,
                i.institution_type,
                i.contact_email,
                i.contact_phone
            FROM scheduled_deductions sd
            LEFT JOIN institutions i ON sd.institution COLLATE utf8mb4_unicode_ci = i.id
            ${whereClause}
            ORDER BY sd.generated_on DESC
            LIMIT ${limitInt} OFFSET ${offset}
        `;

        const files = await executeQuery(query, params);

        // Get total count for pagination
        const countQuery = `
            SELECT COUNT(*) as total
            FROM scheduled_deductions sd
            LEFT JOIN institutions i ON sd.institution COLLATE utf8mb4_unicode_ci = i.id
            ${whereClause}
        `;
        const countResult = await executeQuery(countQuery, params);
        const total = countResult[0].total;
        const pages = Math.ceil(total / parseInt(limit));

        // Get summary statistics
        const summaryQuery = `
            SELECT
                COUNT(*) as total_files,
                COUNT(CASE WHEN sd.status = 'Active' THEN 1 END) as active_files,
                COUNT(CASE WHEN sd.status = 'Elapsed' THEN 1 END) as elapsed_files,
                COUNT(DISTINCT sd.institution) as total_institutions,
                COUNT(CASE WHEN DATE(sd.generated_on) = CURDATE() THEN 1 END) as files_generated_today,
                COUNT(DISTINCT CASE WHEN DATE(sd.generated_on) = CURDATE() THEN sd.institution END) as institutions_processed_today
            FROM scheduled_deductions sd
            WHERE sd.status = 'Active'
        `;

        const summaryResult = await executeQuery(summaryQuery);
        const summary = summaryResult[0];

        // Get payment periods available
        const periodsQuery = `
            SELECT DISTINCT payment_period
            FROM scheduled_deductions
            ORDER BY payment_period DESC
            LIMIT 12
        `;
        const periodsResult = await executeQuery(periodsQuery);
        const availablePeriods = periodsResult.map(p => p.payment_period);

        res.json(formatResponse(true, 'Scheduled deduction files monitoring data retrieved', {
            files: files.map(file => ({
                id: file.scheduled_deduction_id,
                institution_id: file.institution,
                institution_name: file.institution_name,
                institution_code: file.institution_code,
                institution_type: file.institution_type,
                contact_email: file.contact_email,
                contact_phone: file.contact_phone,
                filename: file.file_name,
                payment_period: file.payment_period,
                status: file.status,
                generated_on: file.generated_on,
                download_url: `/api/super-admin/scheduled-deductions/download/${file.file_name}`,
                file_size_mb: 'N/A', // Could be calculated if needed
                days_since_generated: Math.floor((new Date() - new Date(file.generated_on)) / (1000 * 60 * 60 * 24))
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
                total_files: summary.total_files,
                active_files: summary.active_files,
                elapsed_files: summary.elapsed_files,
                total_institutions: summary.total_institutions,
                files_generated_today: summary.files_generated_today,
                institutions_processed_today: summary.institutions_processed_today
            },
            filters: {
                available_periods: availablePeriods,
                available_statuses: ['Active', 'Elapsed'],
                current_filters: {
                    status: status,
                    payment_period: payment_period,
                    institution_id: institution_id
                }
            }
        }));

    } catch (error) {
        console.error('Monitor scheduled deductions error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve scheduled deductions monitoring data', null, [error.message]));
    }
});

// Hub Monitoring: Get detailed stats for scheduled deductions
router.get('/scheduled-deductions/stats', async (req, res) => {
    try {
        const { payment_period } = req.query;

        // Base stats query
        let statsQuery = `
            SELECT
                COUNT(*) as total_files,
                COUNT(DISTINCT sd.institution) as institutions_with_files,
                COUNT(CASE WHEN sd.status = 'Active' THEN 1 END) as active_files,
                COUNT(CASE WHEN sd.status = 'Elapsed' THEN 1 END) as elapsed_files,
                MIN(sd.generated_on) as earliest_generation,
                MAX(sd.generated_on) as latest_generation
            FROM scheduled_deductions sd
        `;

        let params = [];
        if (payment_period) {
            statsQuery += ' WHERE sd.payment_period = ?';
            params.push(payment_period);
        }

        const statsResult = await executeQuery(statsQuery, params);
        const stats = statsResult[0];

        // Institution breakdown
        let institutionQuery = `
            SELECT
                i.id,
                i.institution_name,
                i.institution_code,
                i.institution_type,
                COUNT(sd.scheduled_deduction_id) as total_files,
                MAX(sd.generated_on) as last_generated,
                COUNT(CASE WHEN sd.status = 'Active' THEN 1 END) as active_files
            FROM institutions i
            LEFT JOIN scheduled_deductions sd ON i.id = sd.institution COLLATE utf8mb4_unicode_ci
        `;

        if (payment_period) {
            institutionQuery += ' AND sd.payment_period = ?';
        }

        institutionQuery += `
            WHERE i.institution_type = 'EMPLOYER'
            GROUP BY i.id, i.institution_name, i.institution_code, i.institution_type
            HAVING total_files > 0
            ORDER BY total_files DESC, i.institution_name
        `;

        const institutionStats = await executeQuery(institutionQuery, params);

        // Monthly trends (last 6 months)
        const trendsQuery = `
            SELECT
                sd.payment_period,
                COUNT(*) as files_count,
                COUNT(DISTINCT sd.institution) as institutions_count
            FROM scheduled_deductions sd
            WHERE sd.payment_period >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 6 MONTH), '%Y-%m')
            GROUP BY sd.payment_period
            ORDER BY sd.payment_period DESC
        `;

        const trends = await executeQuery(trendsQuery);

        res.json(formatResponse(true, 'Scheduled deductions statistics retrieved', {
            overall_stats: {
                total_files: stats.total_files,
                institutions_with_files: stats.institutions_with_files,
                active_files: stats.active_files,
                elapsed_files: stats.elapsed_files,
                earliest_generation: stats.earliest_generation,
                latest_generation: stats.latest_generation,
                period_filter: payment_period || 'All periods'
            },
            institution_breakdown: institutionStats.map(inst => ({
                institution_id: inst.id,
                institution_name: inst.institution_name,
                institution_code: inst.institution_code,
                institution_type: inst.institution_type,
                total_files: inst.total_files,
                active_files: inst.active_files,
                last_generated: inst.last_generated,
                status: inst.total_files > 0 ? 'Active' : 'No Files'
            })),
            monthly_trends: trends.map(trend => ({
                payment_period: trend.payment_period,
                files_generated: trend.files_count,
                institutions_processed: trend.institutions_count
            }))
        }));

    } catch (error) {
        console.error('Get scheduled deductions stats error:', error);
        res.status(500).json(formatResponse(false, 'Failed to retrieve scheduled deductions statistics', null, [error.message]));
    }
});

// Hub Monitoring: Download scheduled deduction file (super admin access)
router.get('/scheduled-deductions/download/:filename', async (req, res) => {
    try {
        const { filename } = req.params;

        // Verify file exists in database
        const verifyQuery = `
            SELECT sd.file_name, i.institution_name
            FROM scheduled_deductions sd
            LEFT JOIN institutions i ON sd.institution COLLATE utf8mb4_unicode_ci = i.id
            WHERE sd.file_name = ? AND sd.status = 'Active'
        `;
        const verification = await executeQuery(verifyQuery, [filename]);

        if (verification.length === 0) {
            return res.status(404).json(formatResponse(false, 'File not found or access denied'));
        }

        // Build file path
        const path = require('path');
        const filePath = path.join(__dirname, '../uploads/scheduled_deductions', filename);

        // Check if file exists on disk
        const fs = require('fs');
        if (!fs.existsSync(filePath)) {
            return res.status(404).json(formatResponse(false, 'File not found on disk'));
        }

        // Set headers for download
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        // Send file
        res.sendFile(filePath);

    } catch (error) {
        console.error('Download scheduled file (super admin) error:', error);
        res.status(500).json(formatResponse(false, 'Failed to download file', null, [error.message]));
    }
});

module.exports = router;
