const { executeQuery } = require('../config/database');

class EmployerPayment {
    constructor(data = {}) {
        this.employer_payment_id = data.employer_payment_id;
        this.file_name = data.file_name;
        this.sacco_institution_id = data.sacco_institution_id;
        this.batch_no = data.batch_no;
        this.total_amount = data.total_amount;
        this.employer_institution_id = data.employer_institution_id;
        this.processed_on = data.processed_on;
    }

    async save() {
        try {
            const query = `
                INSERT INTO employer_payments (
                    file_name, sacco_institution_id, employer_institution_id, batch_no, total_amount
                ) VALUES (?, ?, ?, ?, ?)
            `;

            const params = [
                this.file_name,
                this.sacco_institution_id,
                this.employer_institution_id,
                this.batch_no,
                this.total_amount || 0
            ];

            console.log(`🔍 EmployerPayment.save() - Query:`, query);
            console.log(`🔍 EmployerPayment.save() - Params:`, params);
            console.log(`🔍 EmployerPayment.save() - this.total_amount:`, this.total_amount);

            const result = await executeQuery(query, params);
            this.employer_payment_id = result.insertId;
            return this;
        } catch (error) {
            throw error;
        }
    }

    static async findById(id) {
        try {
            const query = `
                SELECT ep.*,
                       si.institution_name as sacco_name,
                       si.institution_code as sacco_code,
                       ei.institution_name as employer_name,
                       ei.institution_code as employer_code
                FROM employer_payments ep
                LEFT JOIN institutions si ON ep.sacco_institution_id COLLATE utf8mb4_unicode_ci = si.id
                LEFT JOIN institutions ei ON ep.employer_institution_id COLLATE utf8mb4_unicode_ci = ei.id
                WHERE ep.employer_payment_id = ?
            `;
            const results = await executeQuery(query, [id]);

            if (results.length === 0) {
                return null;
            }

            return new EmployerPayment(results[0]);
        } catch (error) {
            throw error;
        }
    }

    static async findBySacco(saccoInstitutionId, filters = {}) {
        try {
            let whereClause = 'WHERE ep.sacco_institution_id = ?';
            const params = [saccoInstitutionId];

            if (filters.batch_no) {
                whereClause += ' AND ep.batch_no = ?';
                params.push(filters.batch_no);
            }

            if (filters.employer_institution_id) {
                whereClause += ' AND ep.employer_institution_id = ?';
                params.push(filters.employer_institution_id);
            }

            if (filters.start_date) {
                whereClause += ' AND DATE(ep.processed_on) >= ?';
                params.push(filters.start_date);
            }

            if (filters.end_date) {
                whereClause += ' AND DATE(ep.processed_on) <= ?';
                params.push(filters.end_date);
            }

            // Pagination
            const limit = parseInt(filters.limit || 50);
            const page = parseInt(filters.page || 1);
            const offset = (page - 1) * limit;

            const query = `
                SELECT ep.*,
                       si.institution_name as sacco_name,
                       si.institution_code as sacco_code,
                       ei.institution_name as employer_name,
                       ei.institution_code as employer_code
                FROM employer_payments ep
                LEFT JOIN institutions si ON ep.sacco_institution_id COLLATE utf8mb4_unicode_ci = si.id
                LEFT JOIN institutions ei ON ep.employer_institution_id COLLATE utf8mb4_unicode_ci = ei.id
                ${whereClause}
                ORDER BY ep.processed_on DESC
                LIMIT ${limit} OFFSET ${offset}
            `;

            const countQuery = `
                SELECT COUNT(*) as total
                FROM employer_payments ep
                ${whereClause}
            `;

            const [payments, countResult] = await Promise.all([
                executeQuery(query, params),
                executeQuery(countQuery, params)
            ]);

            const total = countResult[0].total;
            const pages = Math.ceil(total / limit);

            return {
                payments: payments.map(data => new EmployerPayment(data)),
                pagination: {
                    page,
                    limit,
                    total,
                    pages,
                    has_next: page < pages,
                    has_prev: page > 1
                }
            };
        } catch (error) {
            throw error;
        }
    }

    static async findByBatch(batchNo, filters = {}) {
        try {
            let whereClause = 'WHERE ep.batch_no = ?';
            const params = [batchNo];

            if (filters.sacco_institution_id) {
                whereClause += ' AND ep.sacco_institution_id = ?';
                params.push(filters.sacco_institution_id);
            }

            const query = `
                SELECT ep.*,
                       si.institution_name as sacco_name,
                       si.institution_code as sacco_code,
                       ei.institution_name as employer_name,
                       ei.institution_code as employer_code
                FROM employer_payments ep
                LEFT JOIN institutions si ON ep.sacco_institution_id COLLATE utf8mb4_unicode_ci = si.id
                LEFT JOIN institutions ei ON ep.employer_institution_id COLLATE utf8mb4_unicode_ci = ei.id
                ${whereClause}
                ORDER BY ep.processed_on DESC
            `;

            const results = await executeQuery(query, params);
            return results.map(data => new EmployerPayment(data));
        } catch (error) {
            throw error;
        }
    }

    static async getAllForHub(filters = {}) {
        try {
            let whereClause = 'WHERE 1=1';
            const params = [];

            if (filters.sacco_institution_id) {
                whereClause += ' AND ep.sacco_institution_id = ?';
                params.push(filters.sacco_institution_id);
            }

            if (filters.employer_institution_id) {
                whereClause += ' AND ep.employer_institution_id = ?';
                params.push(filters.employer_institution_id);
            }

            if (filters.batch_no) {
                whereClause += ' AND ep.batch_no = ?';
                params.push(filters.batch_no);
            }

            // Pagination
            const limit = parseInt(filters.limit || 50);
            const page = parseInt(filters.page || 1);
            const offset = (page - 1) * limit;

            const query = `
                SELECT ep.*,
                       si.institution_name as sacco_name,
                       si.institution_code as sacco_code,
                       ei.institution_name as employer_name,
                       ei.institution_code as employer_code
                FROM employer_payments ep
                LEFT JOIN institutions si ON ep.sacco_institution_id COLLATE utf8mb4_unicode_ci = si.id
                LEFT JOIN institutions ei ON ep.employer_institution_id COLLATE utf8mb4_unicode_ci = ei.id
                ${whereClause}
                ORDER BY ep.processed_on DESC
                LIMIT ${limit} OFFSET ${offset}
            `;

            const countQuery = `
                SELECT COUNT(*) as total
                FROM employer_payments ep
                ${whereClause}
            `;

            const [payments, countResult] = await Promise.all([
                executeQuery(query, params),
                executeQuery(countQuery, params)
            ]);

            const total = countResult[0].total;
            const pages = Math.ceil(total / limit);

            return {
                payments: payments.map(data => new EmployerPayment(data)),
                pagination: {
                    page,
                    limit,
                    total,
                    pages,
                    has_next: page < pages,
                    has_prev: page > 1
                }
            };
        } catch (error) {
            throw error;
        }
    }

    toJSON() {
        return {
            employer_payment_id: this.employer_payment_id,
            file_name: this.file_name,
            sacco_institution_id: this.sacco_institution_id,
            batch_no: this.batch_no,
            total_amount: parseFloat(this.total_amount || 0),
            employer_institution_id: this.employer_institution_id,
            processed_on: this.processed_on,
            sacco_name: this.sacco_name,
            sacco_code: this.sacco_code,
            employer_name: this.employer_name,
            employer_code: this.employer_code
        };
    }
}

module.exports = EmployerPayment;