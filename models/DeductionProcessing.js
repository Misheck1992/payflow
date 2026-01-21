const { executeQuery } = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class DeductionProcessing {
    constructor(data = {}) {
        this.id = data.id || uuidv4();
        this.institution_id = data.institution_id;
        this.deduction_request_id = data.deduction_request_id;
        this.payroll_period_id = data.payroll_period_id;
        this.employee_id = data.employee_id;
        this.scheduled_amount = data.scheduled_amount;
        this.actual_amount = data.actual_amount;
        this.processing_status = data.processing_status || 'PENDING';
        this.processing_date = data.processing_date;
        this.failure_reason = data.failure_reason;
        this.processed_by = data.processed_by;
        this.financial_institution = data.financial_institution;
        this.created_at = data.created_at;
        this.updated_at = data.updated_at;
        
        // Additional fields from joins
        this.employee_number = data.employee_number;
        this.employee_name = data.employee_name;
        this.request_number = data.request_number;
        this.deduction_type = data.deduction_type;
    }

    async save() {
        try {
            const query = `
                INSERT INTO deduction_processing (
                    id, institution_id, deduction_request_id, payroll_period_id,
                    employee_id, scheduled_amount, actual_amount, processing_status,
                    processing_date, failure_reason, processed_by, financial_institution
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;

            const params = [
                this.id,
                this.institution_id,
                this.deduction_request_id,
                this.payroll_period_id,
                this.employee_id,
                this.scheduled_amount,
                this.actual_amount,
                this.processing_status,
                this.processing_date,
                this.failure_reason,
                this.processed_by,
                this.financial_institution
            ];

            await executeQuery(query, params);
            return this;
        } catch (error) {
            throw error;
        }
    }

    static async findById(id) {
        try {
            const query = `
                SELECT dp.*, 
                       e.employee_number,
                       CONCAT(e.first_name, ' ', e.last_name) as employee_name,
                       dr.request_number,
                       dr.deduction_type,
                       u.username as processed_by_username
                FROM deduction_processing dp
                LEFT JOIN employees e ON dp.employee_id = e.id
                LEFT JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
                LEFT JOIN users u ON dp.processed_by = u.id
                WHERE dp.id = ?
            `;
            const results = await executeQuery(query, [id]);
            
            if (results.length === 0) {
                return null;
            }
            
            return new DeductionProcessing(results[0]);
        } catch (error) {
            throw error;
        }
    }

    static async findByInstitution(institutionId, filters = {}) {
        try {
            let whereClause = 'WHERE dp.institution_id = ?';
            const params = [institutionId];

            if (filters.processing_status) {
                whereClause += ' AND dp.processing_status = ?';
                params.push(filters.processing_status);
            }

            if (filters.employee_id) {
                whereClause += ' AND dp.employee_id = ?';
                params.push(filters.employee_id);
            }

            const query = `
                SELECT dp.*, 
                       e.employee_number,
                       CONCAT(e.first_name, ' ', e.last_name) as employee_name,
                       dr.request_number,
                       dr.deduction_type,
                       u.username as processed_by_username
                FROM deduction_processing dp
                LEFT JOIN employees e ON dp.employee_id = e.id
                LEFT JOIN deduction_requests dr ON dp.deduction_request_id = dr.id
                LEFT JOIN users u ON dp.processed_by = u.id
                ${whereClause}
                ORDER BY dp.created_at DESC
                LIMIT ${filters.limit || 50}
            `;

            const results = await executeQuery(query, params);
            return results.map(data => new DeductionProcessing(data));
        } catch (error) {
            throw error;
        }
    }

    static async createBatch(processingRecords) {
        try {
            if (!processingRecords || processingRecords.length === 0) {
                return [];
            }

            // Create placeholders for each record (12 fields now including batch_code)
            const placeholders = processingRecords.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');

            const query = `
                INSERT INTO deduction_processing (
                    id, institution_id, deduction_request_id, payroll_period_id,
                    employee_id, scheduled_amount, actual_amount, processing_status,
                    processing_date, processed_by, financial_institution, batch_code
                ) VALUES ${placeholders}
            `;

            // Flatten the values array
            const values = [];
            processingRecords.forEach(record => {
                values.push(
                    record.id || uuidv4(),
                    record.institution_id,
                    record.deduction_request_id,
                    record.payroll_period_id,
                    record.employee_id,
                    record.scheduled_amount,
                    record.actual_amount,
                    record.processing_status || 'PROCESSED',
                    record.processing_date || new Date(),
                    record.processed_by,
                    record.financial_institution,
                    record.batch_code
                );
            });

            await executeQuery(query, values);
            return processingRecords;
        } catch (error) {
            throw error;
        }
    }

    async updateStatus(status, processedBy, failureReason = null) {
        try {
            const query = `
                UPDATE deduction_processing 
                SET processing_status = ?, 
                    processed_by = ?,
                    processing_date = NOW(),
                    failure_reason = ?,
                    updated_at = NOW()
                WHERE id = ?
            `;
            
            await executeQuery(query, [status, processedBy, failureReason, this.id]);
            
            this.processing_status = status;
            this.processed_by = processedBy;
            this.failure_reason = failureReason;
            
            return this;
        } catch (error) {
            throw error;
        }
    }

    toJSON() {
        return {
            id: this.id,
            institution_id: this.institution_id,
            deduction_request_id: this.deduction_request_id,
            payroll_period_id: this.payroll_period_id,
            employee_id: this.employee_id,
            scheduled_amount: this.scheduled_amount,
            actual_amount: this.actual_amount,
            processing_status: this.processing_status,
            processing_date: this.processing_date,
            failure_reason: this.failure_reason,
            processed_by: this.processed_by,
            created_at: this.created_at,
            updated_at: this.updated_at,
            employee_number: this.employee_number,
            employee_name: this.employee_name,
            request_number: this.request_number,
            deduction_type: this.deduction_type,
            processed_by_username: this.processed_by_username
        };
    }
}

module.exports = DeductionProcessing;
