const { executeQuery, executeTransaction } = require('../config/database');
const { generateUUID, generateInstitutionCode } = require('../utils/helpers');
const Role = require('./Role');

class Institution {
    constructor(data) {
        this.id = data.id || generateUUID();
        this.institution_code = data.institution_code;
        this.institution_name = data.institution_name;
        this.institution_type = data.institution_type;
        this.status = data.status || 'PENDING';
        this.registration_number = data.registration_number;
        this.tax_number = data.tax_number;
        this.contact_phone = data.contact_phone;
        this.contact_email = data.contact_email;
        this.physical_address = data.physical_address;
        this.postal_address = data.postal_address;
        this.website = data.website;
        this.logo_url = data.logo_url;
        this.settings = data.settings || {};
        this.features_enabled = data.features_enabled || {};
        this.institution_id = data.institution_id;
        this.created_by = data.created_by;
        this.updated_by = data.updated_by;
    }

    // Create new institution
    async save() {
        try {
            // Generate institution code if not provided
            if (!this.institution_code) {
                this.institution_code = generateInstitutionCode(
                    this.institution_name,
                    this.institution_type
                );
            }

            // Use transaction to create institution and default roles
            const queries = [
                {
                    query: `
                        INSERT INTO institutions (
                            id, institution_code, institution_name, institution_type, status,
                            registration_number, tax_number, contact_phone, contact_email,
                            physical_address, postal_address, website, logo_url,
                            settings, features_enabled, institution_id, created_by
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `,
                    params: [
                        this.id,
                        this.institution_code,
                        this.institution_name,
                        this.institution_type,
                        this.status,
                        this.registration_number || null,
                        this.tax_number || null,
                        this.contact_phone || null,
                        this.contact_email || null,
                        this.physical_address || null,
                        this.postal_address || null,
                        this.website || null,
                        this.logo_url || null,
                        JSON.stringify(this.settings),
                        JSON.stringify(this.features_enabled),
                        this.institution_id || null,
                        this.created_by || null
                    ]
                }
            ];

            await executeTransaction(queries);

            // Create default roles for the institution
            try {
                await Role.createDefaultRoles(this.id, this.institution_type, this.created_by);
            } catch (roleError) {
                console.error('Error creating default roles:', roleError);
                // Don't fail institution creation if role creation fails
            }

            return this;
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                if (error.message.includes('institution_code')) {
                    throw new Error('Institution code already exists');
                }
            }
            throw error;
        }
    }

    // Update institution
    async update(updateData) {
        try {
            const updateFields = [];
            const params = [];

            // Build dynamic update query
            Object.keys(updateData).forEach(key => {
                if (key !== 'id' && updateData[key] !== undefined) {
                    updateFields.push(`${key} = ?`);
                    if (key === 'settings' || key === 'features_enabled') {
                        params.push(JSON.stringify(updateData[key]));
                    } else {
                        params.push(updateData[key]);
                    }
                }
            });

            if (updateFields.length === 0) {
                throw new Error('No fields to update');
            }

            updateFields.push('updated_at = CURRENT_TIMESTAMP');
            params.push(this.id);

            const query = `
                UPDATE institutions 
                SET ${updateFields.join(', ')}
                WHERE id = ?
            `;

            const result = await executeQuery(query, params);
            
            if (result.affectedRows === 0) {
                throw new Error('Institution not found');
            }

            // Update current instance
            Object.assign(this, updateData);
            return this;
        } catch (error) {
            throw error;
        }
    }

    // Static methods
    static async findById(id) {
        try {
            const query = 'SELECT * FROM institutions WHERE id = ?';
            const results = await executeQuery(query, [id]);
            
            if (results.length === 0) {
                return null;
            }

            const institutionData = results[0];
            // Parse JSON fields safely
            if (institutionData.settings) {
                try {
                    if (typeof institutionData.settings === 'string') {
                        institutionData.settings = JSON.parse(institutionData.settings);
                    }
                } catch (e) {
                    console.error('Error parsing institution settings:', e);
                    institutionData.settings = {};
                }
            }
            if (institutionData.features_enabled) {
                try {
                    if (typeof institutionData.features_enabled === 'string') {
                        institutionData.features_enabled = JSON.parse(institutionData.features_enabled);
                    }
                } catch (e) {
                    console.error('Error parsing institution features_enabled:', e);
                    institutionData.features_enabled = {};
                }
            }

            return new Institution(institutionData);
        } catch (error) {
            throw error;
        }
    }

    static async findByCode(institutionCode) {
        try {
            const query = 'SELECT * FROM institutions WHERE institution_code = ?';
            const results = await executeQuery(query, [institutionCode]);
            
            if (results.length === 0) {
                return null;
            }

            const institutionData = results[0];
            // Parse JSON fields safely
            if (institutionData.settings) {
                try {
                    if (typeof institutionData.settings === 'string') {
                        institutionData.settings = JSON.parse(institutionData.settings);
                    }
                } catch (e) {
                    console.error('Error parsing institution settings:', e);
                    institutionData.settings = {};
                }
            }
            if (institutionData.features_enabled) {
                try {
                    if (typeof institutionData.features_enabled === 'string') {
                        institutionData.features_enabled = JSON.parse(institutionData.features_enabled);
                    }
                } catch (e) {
                    console.error('Error parsing institution features_enabled:', e);
                    institutionData.features_enabled = {};
                }
            }

            return new Institution(institutionData);
        } catch (error) {
            throw error;
        }
    }

    static async findAll(filters = {}, pagination = {}) {
        try {
            let query = 'SELECT * FROM institutions WHERE 1=1';
            const params = [];

            // Apply filters
            if (filters.institution_type) {
                query += ' AND institution_type = ?';
                params.push(filters.institution_type);
            }

            if (filters.status) {
                query += ' AND status = ?';
                params.push(filters.status);
            }

            if (filters.search) {
                query += ' AND (institution_name LIKE ? OR institution_code LIKE ?)';
                params.push(`%${filters.search}%`, `%${filters.search}%`);
            }

            // Add ordering
            query += ' ORDER BY created_at DESC';

            // Add pagination
            if (pagination.limit && pagination.limit > 0) {
                const limit = parseInt(pagination.limit);
                const offset = parseInt(pagination.offset) || 0;
                query += ` LIMIT ${limit}`;

                if (offset > 0) {
                    query += ` OFFSET ${offset}`;
                }
            }

            const results = await executeQuery(query, params);
            
            return results.map(institutionData => {
                // Parse JSON fields safely
                try {
                    if (institutionData.settings && typeof institutionData.settings === 'string') {
                        institutionData.settings = JSON.parse(institutionData.settings);
                    }
                } catch (e) {
                    institutionData.settings = {};
                }

                try {
                    if (institutionData.features_enabled && typeof institutionData.features_enabled === 'string') {
                        institutionData.features_enabled = JSON.parse(institutionData.features_enabled);
                    }
                } catch (e) {
                    institutionData.features_enabled = {};
                }

                return new Institution(institutionData);
            });
        } catch (error) {
            throw error;
        }
    }

    static async count(filters = {}) {
        try {
            let query = 'SELECT COUNT(*) as total FROM institutions WHERE 1=1';
            const params = [];

            // Apply same filters as findAll
            if (filters.institution_type) {
                query += ' AND institution_type = ?';
                params.push(filters.institution_type);
            }

            if (filters.status) {
                query += ' AND status = ?';
                params.push(filters.status);
            }

            if (filters.search) {
                query += ' AND (institution_name LIKE ? OR institution_code LIKE ?)';
                params.push(`%${filters.search}%`, `%${filters.search}%`);
            }

            const results = await executeQuery(query, params);
            return results[0].total;
        } catch (error) {
            throw error;
        }
    }

    static async delete(id) {
        try {
            const query = 'DELETE FROM institutions WHERE id = ?';
            const result = await executeQuery(query, [id]);
            
            return result.affectedRows > 0;
        } catch (error) {
            throw error;
        }
    }

    // Instance methods
    toJSON() {
        return {
            id: this.id,
            institution_code: this.institution_code,
            institution_name: this.institution_name,
            institution_type: this.institution_type,
            status: this.status,
            registration_number: this.registration_number,
            tax_number: this.tax_number,
            contact_phone: this.contact_phone,
            contact_email: this.contact_email,
            physical_address: this.physical_address,
            postal_address: this.postal_address,
            website: this.website,
            logo_url: this.logo_url,
            settings: this.settings,
            features_enabled: this.features_enabled,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
    }
}

module.exports = Institution;
