const { executeQuery } = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class DeductionFile {
    constructor(data = {}) {
        this.deduction_file_id = data.deduction_file_id;
        this.institution_id = data.institution_id;
        this.file = data.file;
        this.total_invoice = data.total_invoice;
        this.approved_by = data.approved_by;
        this.created_on = data.created_on;
        this.approved_on = data.approved_on;
        this.comment = data.comment;
        this.batch_code = data.batch_code;
    }

    async save() {
        try {
            const query = `
                INSERT INTO deduction_files (
                    institution_id, file, total_invoice, approved_by, comment, batch_code
                ) VALUES (?, ?, ?, ?, ?, ?)
            `;

            const params = [
                this.institution_id,
                this.file,
                this.total_invoice,
                this.approved_by || '',
                this.comment || '',
                this.batch_code
            ];

            const result = await executeQuery(query, params);
            this.deduction_file_id = result.insertId;
            return this;
        } catch (error) {
            throw error;
        }
    }

    static async findById(id) {
        try {
            const query = `
                SELECT df.*
                FROM deduction_files df
                WHERE df.deduction_file_id = ?
            `;
            const results = await executeQuery(query, [id]);

            if (results.length === 0) {
                return null;
            }

            return new DeductionFile(results[0]);
        } catch (error) {
            throw error;
        }
    }

    static async findByInstitution(institutionId, filters = {}) {
        try {
            let whereClause = 'WHERE df.institution_id = ?';
            const params = [institutionId];

            if (filters.file_status) {
                whereClause += ' AND df.file_status = ?';
                params.push(filters.file_status);
            }

            if (filters.approval_status) {
                whereClause += ' AND df.approval_status = ?';
                params.push(filters.approval_status);
            }

            const query = `
                SELECT df.*
                FROM deduction_files df
                ${whereClause}
                ORDER BY df.created_on DESC
                LIMIT ${filters.limit || 50}
            `;

            const results = await executeQuery(query, params);
            return results.map(data => new DeductionFile(data));
        } catch (error) {
            throw error;
        }
    }

    static async findByFilename(filename) {
        try {
            const query = `
                SELECT * FROM deduction_files
                WHERE file = ?
                LIMIT 1
            `;
            const results = await executeQuery(query, [filename]);

            if (results.length === 0) {
                return null;
            }

            return new DeductionFile(results[0]);
        } catch (error) {
            throw error;
        }
    }

    async approve(approvedBy, comment = null) {
        try {
            const query = `
                UPDATE deduction_files
                SET approved_by = ?,
                    approved_on = NOW(),
                    comment = ?
                WHERE deduction_file_id = ?
            `;

            await executeQuery(query, [approvedBy, comment, this.deduction_file_id]);

            this.approved_by = approvedBy;
            this.approved_on = new Date();
            this.comment = comment;

            return this;
        } catch (error) {
            throw error;
        }
    }

    async reject(rejectedBy, comment) {
        try {
            const query = `
                UPDATE deduction_files
                SET approved_by = ?,
                    approved_on = NOW(),
                    comment = ?
                WHERE deduction_file_id = ?
            `;

            await executeQuery(query, [rejectedBy, comment, this.deduction_file_id]);

            this.approved_by = rejectedBy;
            this.approved_on = new Date();
            this.comment = comment;

            return this;
        } catch (error) {
            throw error;
        }
    }

    // Get full file path for file operations
    getFullFilePath() {
        const path = require('path');
        return path.join(__dirname, '../uploads/deduction-files', this.file);
    }

    // Get relative file path for URLs
    getRelativeFilePath() {
        return `uploads/deduction-files/${this.file}`;
    }

    toJSON() {
        return {
            id: this.deduction_file_id,
            institution_id: this.institution_id,
            file: this.file, // Just the filename
            file_path: this.getRelativeFilePath(), // Full relative path for URLs
            total_invoice: this.total_invoice,
            approved_by: this.approved_by,
            created_on: this.created_on,
            approved_on: this.approved_on,
            comment: this.comment,
            batch_code: this.batch_code
        };
    }
}

module.exports = DeductionFile;
