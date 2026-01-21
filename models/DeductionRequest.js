const { executeQuery } = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class DeductionRequest {
    constructor(data = {}) {
        this.id = data.id || uuidv4();
        this.institution_id = data.institution_id;
        this.request_number = data.request_number;
        this.member_id = data.member_id;
        this.employee_id = data.employee_id;
        this.employer_institution_id = data.employer_institution_id;
        this.deduction_type = data.deduction_type;
        this.amount = data.amount;
        this.start_date = data.start_date;
        this.end_date = data.end_date;
        this.number_of_installments = data.number_of_installments;
        this.remaining_installments = data.remaining_installments;
        this.request_status = data.request_status || 'APPROVED'; // Default to APPROVED as requested
        this.reason = data.reason;
        this.external_reference = data.external_reference;
        this.is_reservation = data.is_reservation || 'No'; // Default to 'No'
        this.requested_at = data.requested_at;
        this.requested_by = data.requested_by;
        this.approved_at = data.approved_at;
        this.approved_by = data.approved_by;
        this.updated_at = data.updated_at;
        
        // Additional fields from joins - Employee information
        this.employee_number = data.employee_number;
        this.first_name = data.first_name;
        this.last_name = data.last_name;
        this.middle_name = data.middle_name;
        this.employee_full_name = data.employee_full_name;
        this.employee_email = data.employee_email;
        this.employee_phone = data.employee_phone;
        this.employee_salary = data.employee_salary;

        // Institution information
        this.employer_name = data.employer_name;
        this.employer_code = data.employer_code;
        this.requester_name = data.requester_name;

        // Legacy field for backward compatibility
        this.employee_name = data.employee_name || data.employee_full_name;
    }

    // Convert boolean to Yes/No for database storage
    static booleanToYesNo(value) {
        if (typeof value === 'boolean') {
            return value ? 'Yes' : 'No';
        }
        if (typeof value === 'string') {
            const lowerValue = value.toLowerCase();
            if (lowerValue === 'true' || lowerValue === 'yes' || lowerValue === '1') {
                return 'Yes';
            }
            if (lowerValue === 'false' || lowerValue === 'no' || lowerValue === '0') {
                return 'No';
            }
        }
        return 'No'; // Default to 'No'
    }

    // Convert Yes/No to boolean for API response
    static yesNoToBoolean(value) {
        return value === 'Yes';
    }

    // Set is_reservation with automatic conversion
    setIsReservation(value) {
        this.is_reservation = DeductionRequest.booleanToYesNo(value);
    }

    // Get is_reservation as boolean
    getIsReservationBoolean() {
        return DeductionRequest.yesNoToBoolean(this.is_reservation);
    }

    async save() {
        try {
            // Generate request number if not provided
            if (!this.request_number) {
                this.request_number = await this.generateRequestNumber();
            }

            // Create or get member record for the employee
            const memberId = await this.createOrGetMember();

            const query = `
                INSERT INTO deduction_requests (
                    id, institution_id, request_number, member_id, employee_id,
                    employer_institution_id, deduction_type, amount, start_date,
                    end_date, number_of_installments, remaining_installments,
                    request_status, reason, external_reference, is_reservation, requested_by,
                    approved_at, approved_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)
            `;

            const params = [
                this.id,
                this.institution_id,
                this.request_number,
                memberId,
                this.employee_id,
                this.employer_institution_id,
                this.deduction_type,
                this.amount,
                this.start_date,
                this.end_date || null,
                this.number_of_installments || null,
                this.remaining_installments || this.number_of_installments || null,
                this.request_status,
                this.reason || null,
                this.external_reference || null,
                this.is_reservation,
                this.requested_by,
                this.requested_by
            ];

            await executeQuery(query, params);
            return this;
        } catch (error) {
            throw error;
        }
    }

    async generateRequestNumber() {
        try {
            const query = `
                SELECT COUNT(*) as count
                FROM deduction_requests
                WHERE institution_id = ?
                AND YEAR(requested_at) = YEAR(NOW())
            `;
            const result = await executeQuery(query, [this.institution_id]);
            const count = result[0].count + 1;
            const year = new Date().getFullYear();
            return `DR${year}${String(count).padStart(6, '0')}`;
        } catch (error) {
            throw error;
        }
    }

    async createOrGetMember() {
        try {
            // Check if member already exists
            const checkQuery = `
                SELECT id FROM institution_members
                WHERE institution_id = ? AND employee_id = ?
            `;
            const existing = await executeQuery(checkQuery, [this.institution_id, this.employee_id]);

            if (existing.length > 0) {
                return existing[0].id;
            }

            // Create new member
            const memberId = uuidv4();
            const memberNumber = await this.generateMemberNumber();

            const insertQuery = `
                INSERT INTO institution_members (
                    id, institution_id, member_number, employee_id,
                    employer_institution_id, membership_date, membership_status
                ) VALUES (?, ?, ?, ?, ?, CURDATE(), 'ACTIVE')
            `;

            await executeQuery(insertQuery, [
                memberId,
                this.institution_id,
                memberNumber,
                this.employee_id,
                this.employer_institution_id
            ]);

            return memberId;
        } catch (error) {
            throw error;
        }
    }

    async generateMemberNumber() {
        try {
            const query = `
                SELECT COUNT(*) as count
                FROM institution_members
                WHERE institution_id = ?
            `;
            const result = await executeQuery(query, [this.institution_id]);
            const count = result[0].count + 1;
            return `MEM${String(count).padStart(6, '0')}`;
        } catch (error) {
            throw error;
        }
    }

    static async findById(id) {
        try {
            const query = `
                SELECT
                    dr.*,
                    e.employee_number,
                    e.first_name,
                    e.last_name,
                    e.middle_name,
                    CONCAT(e.first_name, ' ', COALESCE(e.middle_name, ''), ' ', e.last_name) as employee_full_name,
                    e.email as employee_email,
                    e.phone_number as employee_phone,
                    e.basic_salary as employee_salary,
                    ei.institution_name as employer_name,
                    ei.institution_code as employer_code,
                    ri.institution_name as requester_name
                FROM deduction_requests dr
                LEFT JOIN employees e ON dr.employee_id = e.id
                LEFT JOIN institutions ei ON dr.employer_institution_id = ei.id
                LEFT JOIN institutions ri ON dr.institution_id = ri.id
                WHERE dr.id = ?
            `;
            const results = await executeQuery(query, [id]);

            if (results.length === 0) {
                return null;
            }

            return new DeductionRequest(results[0]);
        } catch (error) {
            throw error;
        }
    }

    // Find requests made by a SACCO (requester view)
    static async findByRequester(institutionId, filters = {}) {
        try {
            const query = `
                SELECT
                    dr.*,
                    e.employee_number,
                    e.first_name,
                    e.last_name,
                    e.middle_name,
                    CONCAT(e.first_name, ' ', COALESCE(e.middle_name, ''), ' ', e.last_name) as employee_full_name,
                    e.email as employee_email,
                    e.phone_number as employee_phone,
                    e.basic_salary as employee_salary,
                    ei.institution_name as employer_name,
                    ei.institution_code as employer_code,
                    ri.institution_name as requester_name
                FROM deduction_requests dr
                LEFT JOIN employees e ON dr.employee_id = e.id
                LEFT JOIN institutions ei ON dr.employer_institution_id = ei.id
                LEFT JOIN institutions ri ON dr.institution_id = ri.id
                WHERE dr.institution_id = ?
                ORDER BY dr.requested_at DESC
                LIMIT 50
            `;

            const results = await executeQuery(query, [institutionId]);
            return results.map(data => new DeductionRequest(data));
        } catch (error) {
            throw error;
        }
    }

    // Find requests received by an Employer (requested entity view)
    static async findByEmployer(institutionId, filters = {}) {
        try {
            let query = `
                SELECT
                    dr.*,
                    e.employee_number,
                    e.first_name,
                    e.last_name,
                    e.middle_name,
                    CONCAT(e.first_name, ' ', COALESCE(e.middle_name, ''), ' ', e.last_name) as employee_full_name,
                    e.email as employee_email,
                    e.phone_number as employee_phone,
                    e.basic_salary as employee_salary,
                    ei.institution_name as employer_name,
                    ei.institution_code as employer_code,
                    ri.institution_name as requester_name
                FROM deduction_requests dr
                LEFT JOIN employees e ON dr.employee_id = e.id
                LEFT JOIN institutions ei ON dr.employer_institution_id = ei.id
                LEFT JOIN institutions ri ON dr.institution_id = ri.id
                WHERE dr.employer_institution_id = ?
            `;

            const params = [institutionId];

            // Filter by status if provided
            if (filters.request_status) {
                query += ` AND dr.request_status = ?`;
                params.push(filters.request_status);
            }

            // Filter by deduction type if provided
            if (filters.deduction_type) {
                query += ` AND dr.deduction_type = ?`;
                params.push(filters.deduction_type);
            }

            // Filter for requests due (before cutoff day)
            if (filters.due_only) {
                // Get payment cutoff day from system settings
                const cutoffQuery = `
                    SELECT setting_value
                    FROM system_settings
                    WHERE institution_id = ? AND setting_key = 'payment_cutoff_day'
                `;
                const cutoffResults = await executeQuery(cutoffQuery, [institutionId]);

                if (cutoffResults.length > 0 && cutoffResults[0].setting_value) {
                    const cutoffDay = parseInt(cutoffResults[0].setting_value);

                    // Add condition to filter requests created before cutoff day
                    query += ` AND DAY(dr.requested_at) < ${cutoffDay}`;
                }
            }

            // Search filter
            if (filters.search) {
                query += ` AND (
                    e.first_name LIKE ? OR
                    e.last_name LIKE ? OR
                    e.employee_number LIKE ? OR
                    dr.request_number LIKE ?
                )`;
                const searchTerm = `%${filters.search}%`;
                params.push(searchTerm, searchTerm, searchTerm, searchTerm);
            }

            query += ` ORDER BY dr.requested_at DESC`;

            // Apply pagination
            const limit = parseInt(filters.limit) || 50;
            const page = parseInt(filters.page) || 1;
            const offset = (page - 1) * limit;

            query += ` LIMIT ${limit} OFFSET ${offset}`;

            const results = await executeQuery(query, params);
            return results.map(data => new DeductionRequest(data));
        } catch (error) {
            throw error;
        }
    }

    // Find all due requests across all employers (for hub users)
    static async findAllDueRequests(filters = {}) {
        try {
            let query = `
                SELECT
                    dr.*,
                    e.employee_number,
                    e.first_name,
                    e.last_name,
                    e.middle_name,
                    CONCAT(e.first_name, ' ', COALESCE(e.middle_name, ''), ' ', e.last_name) as employee_full_name,
                    e.email as employee_email,
                    e.phone_number as employee_phone,
                    e.basic_salary as employee_salary,
                    ei.institution_name as employer_name,
                    ei.institution_code as employer_code,
                    ri.institution_name as requester_name,
                    ss.setting_value as cutoff_day
                FROM deduction_requests dr
                LEFT JOIN employees e ON dr.employee_id = e.id
                LEFT JOIN institutions ei ON dr.employer_institution_id = ei.id
                LEFT JOIN institutions ri ON dr.institution_id = ri.id
                LEFT JOIN system_settings ss ON ss.institution_id = dr.employer_institution_id
                    AND ss.setting_key = 'payment_cutoff_day'
                WHERE 1=1
            `;

            const params = [];

            // Filter by employer institution if provided
            if (filters.employer_institution_id) {
                query += ` AND dr.employer_institution_id = ?`;
                params.push(filters.employer_institution_id);
            }

            // Filter by status if provided
            if (filters.request_status) {
                query += ` AND dr.request_status = ?`;
                params.push(filters.request_status);
            }

            // Filter by deduction type if provided
            if (filters.deduction_type) {
                query += ` AND dr.deduction_type = ?`;
                params.push(filters.deduction_type);
            }

            // Filter for due requests only (before cutoff day)
            if (filters.due_only) {
                query += ` AND ss.setting_value IS NOT NULL
                    AND DAY(dr.requested_at) < CAST(ss.setting_value AS UNSIGNED)`;
            }

            // Search filter
            if (filters.search) {
                query += ` AND (
                    e.first_name LIKE ? OR
                    e.last_name LIKE ? OR
                    e.employee_number LIKE ? OR
                    dr.request_number LIKE ? OR
                    ei.institution_name LIKE ? OR
                    ri.institution_name LIKE ?
                )`;
                const searchTerm = `%${filters.search}%`;
                params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
            }

            query += ` ORDER BY dr.requested_at DESC`;

            // Apply pagination
            const limit = parseInt(filters.limit) || 50;
            const page = parseInt(filters.page) || 1;
            const offset = (page - 1) * limit;

            query += ` LIMIT ${limit} OFFSET ${offset}`;

            const results = await executeQuery(query, params);
            return results.map(data => new DeductionRequest(data));
        } catch (error) {
            throw error;
        }
    }

    static async getStats(institutionId, isRequester = true) {
        try {
            const whereClause = isRequester ? 'institution_id' : 'employer_institution_id';
            const query = `
                SELECT
                    COUNT(*) as total_requests,
                    COUNT(CASE WHEN request_status = 'PENDING' THEN 1 END) as pending_requests,
                    COUNT(CASE WHEN request_status = 'APPROVED' THEN 1 END) as approved_requests,
                    COUNT(CASE WHEN request_status = 'PROCESSED' THEN 1 END) as processed_requests,
                    COUNT(CASE WHEN request_status = 'CANCELLED' THEN 1 END) as cancelled_requests,
                    SUM(CASE WHEN request_status = 'APPROVED' THEN amount ELSE 0 END) as total_approved_amount,
                    SUM(CASE WHEN request_status = 'PROCESSED' THEN amount ELSE 0 END) as total_processed_amount
                FROM deduction_requests
                WHERE ${whereClause} = ?
            `;

            const results = await executeQuery(query, [institutionId]);
            return results[0];
        } catch (error) {
            throw error;
        }
    }

    async update(data) {
        try {
            const fields = [];
            const params = [];

            // Only update allowed fields
            const allowedFields = [
                'request_status', 'reason', 'external_reference', 'end_date',
                'number_of_installments', 'remaining_installments', 'approved_by', 'is_reservation'
            ];

            allowedFields.forEach(field => {
                if (data[field] !== undefined) {
                    fields.push(`${field} = ?`);
                    params.push(data[field]);
                    this[field] = data[field];
                }
            });

            if (fields.length === 0) {
                return this;
            }

            fields.push('updated_at = NOW()');
            params.push(this.id);

            const query = `UPDATE deduction_requests SET ${fields.join(', ')} WHERE id = ?`;
            await executeQuery(query, params);

            return this;
        } catch (error) {
            throw error;
        }
    }

    async delete() {
        try {
            const query = 'UPDATE deduction_requests SET request_status = "CANCELLED" WHERE id = ?';
            const result = await executeQuery(query, [this.id]);
            return result.affectedRows > 0;
        } catch (error) {
            throw error;
        }
    }

    // Convert to JSON with employee information
    toJSON() {
        return {
            // Core deduction request fields
            id: this.id,
            institution_id: this.institution_id,
            request_number: this.request_number,
            member_id: this.member_id,
            employee_id: this.employee_id,
            employer_institution_id: this.employer_institution_id,
            deduction_type: this.deduction_type,
            amount: this.amount,
            start_date: this.start_date,
            end_date: this.end_date,
            number_of_installments: this.number_of_installments,
            remaining_installments: this.remaining_installments,
            request_status: this.request_status,
            reason: this.reason,
            external_reference: this.external_reference,
            is_reservation: this.getIsReservationBoolean(), // Convert to boolean for API response
            requested_at: this.requested_at,
            requested_by: this.requested_by,
            approved_at: this.approved_at,
            approved_by: this.approved_by,
            updated_at: this.updated_at,

            // Employee information
            employee: {
                id: this.employee_id,
                employee_number: this.employee_number,
                first_name: this.first_name,
                last_name: this.last_name,
                middle_name: this.middle_name,
                full_name: this.employee_full_name,
                email: this.employee_email,
                phone_number: this.employee_phone,
                basic_salary: this.employee_salary
            },

            // Institution information
            employer: {
                id: this.employer_institution_id,
                name: this.employer_name,
                code: this.employer_code
            },

            requester: {
                id: this.institution_id,
                name: this.requester_name
            },

            // Legacy fields for backward compatibility
            employee_name: this.employee_name || this.employee_full_name,
            employee_number: this.employee_number,
            employer_name: this.employer_name,
            requester_name: this.requester_name
        };
    }
}

module.exports = DeductionRequest;
