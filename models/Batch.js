const { executeQuery } = require('../config/database');

class Batch {
    constructor(data = {}) {
        this.batch_id = data.batch_id || data.id;
        this.batch_number = data.batch_number;
        this.batch_code = data.batch_code;
        this.batch_name = data.batch_name;
        this.batch_status = data.batch_status || data.status || 'Active';
        this.batch_date = data.batch_date || data.created_at;
        this.used_at = data.used_at;
        this.created_by = data.created_by;
        this.description = data.description;
    }

    async save() {
        try {
            const query = `
                INSERT INTO batches (
                    batch_number, batch_code, batch_name, batch_status, created_by, description
                ) VALUES (?, ?, ?, ?, ?, ?)
            `;

            const params = [
                this.batch_number,
                this.batch_code,
                this.batch_name,
                this.batch_status,
                this.created_by,
                this.description
            ];

            const result = await executeQuery(query, params);
            this.batch_id = result.insertId;
            return this;
        } catch (error) {
            throw error;
        }
    }

    async update(data) {
        try {
            const fields = [];
            const params = [];

            if (data.batch_status !== undefined || data.status !== undefined) {
                fields.push('batch_status = ?');
                params.push(data.batch_status || data.status);
            }

            if (data.used_at !== undefined) {
                fields.push('used_at = ?');
                params.push(data.used_at);
            }

            if (data.batch_name !== undefined) {
                fields.push('batch_name = ?');
                params.push(data.batch_name);
            }

            if (data.description !== undefined) {
                fields.push('description = ?');
                params.push(data.description);
            }

            if (fields.length === 0) {
                return this;
            }

            params.push(this.batch_id);

            const query = `UPDATE batches SET ${fields.join(', ')} WHERE batch_id = ?`;
            await executeQuery(query, params);

            // Update local properties
            Object.assign(this, data);
            return this;
        } catch (error) {
            throw error;
        }
    }

    static async findById(id) {
        try {
            const query = 'SELECT * FROM batches WHERE batch_id = ?';
            const results = await executeQuery(query, [id]);

            if (results.length === 0) {
                return null;
            }

            return new Batch(results[0]);
        } catch (error) {
            throw error;
        }
    }

    static async findByCode(batch_code) {
        try {
            const query = 'SELECT * FROM batches WHERE batch_code = ?';
            const results = await executeQuery(query, [batch_code]);

            if (results.length === 0) {
                return null;
            }

            return new Batch(results[0]);
        } catch (error) {
            throw error;
        }
    }

    static async getActiveBatch() {
        try {
            const query = 'SELECT * FROM batches WHERE batch_status = "Active" ORDER BY batch_date DESC LIMIT 1';
            const results = await executeQuery(query);

            if (results.length === 0) {
                return null;
            }

            return new Batch(results[0]);
        } catch (error) {
            throw error;
        }
    }

    static async getAllBatches(limit = 50, page = 1) {
        try {
            const offset = (parseInt(page) - 1) * parseInt(limit);
            const limitInt = parseInt(limit);

            const query = `
                SELECT * FROM batches
                ORDER BY batch_date DESC
                LIMIT ${limitInt} OFFSET ${offset}
            `;

            const countQuery = 'SELECT COUNT(*) as total FROM batches';

            const [batches, countResult] = await Promise.all([
                executeQuery(query),
                executeQuery(countQuery)
            ]);

            const total = countResult[0].total;
            const pages = Math.ceil(total / limitInt);

            return {
                batches: batches.map(batch => new Batch(batch)),
                pagination: {
                    page: parseInt(page),
                    limit: limitInt,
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

    static async markAsUsed(batch_code, used_at = null) {
        try {
            const query = `
                UPDATE batches
                SET batch_status = 'Used', used_at = ?
                WHERE batch_code = ?
            `;

            await executeQuery(query, [used_at || new Date(), batch_code]);
            return true;
        } catch (error) {
            throw error;
        }
    }

    static async createNextBatch(created_by = null) {
        try {
            // Get the latest batch number
            const latestQuery = `
                SELECT batch_code, batch_number FROM batches
                WHERE batch_code LIKE 'BATCH_%'
                ORDER BY batch_number DESC LIMIT 1
            `;

            const latestResult = await executeQuery(latestQuery);
            let nextNumber = 1;

            if (latestResult.length > 0) {
                nextNumber = latestResult[0].batch_number + 1;
            }

            const nextBatchCode = `BATCH_${String(nextNumber).padStart(3, '0')}`;
            const nextBatchName = `Processing Batch ${nextNumber}`;

            const newBatch = new Batch({
                batch_number: nextNumber,
                batch_code: nextBatchCode,
                batch_name: nextBatchName,
                batch_status: 'Active',
                created_by: created_by,
                description: `Automatically created processing batch ${nextNumber}`
            });

            await newBatch.save();
            return newBatch;
        } catch (error) {
            throw error;
        }
    }

    toJSON() {
        return {
            id: this.batch_id,
            batch_id: this.batch_id,
            batch_number: this.batch_number,
            batch_code: this.batch_code,
            batch_name: this.batch_name,
            status: this.batch_status,
            batch_status: this.batch_status,
            created_at: this.batch_date,
            batch_date: this.batch_date,
            used_at: this.used_at,
            created_by: this.created_by,
            description: this.description
        };
    }
}

module.exports = Batch;
