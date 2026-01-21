const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { executeQuery, executeTransaction } = require('../config/database');
const { generateUUID } = require('../utils/helpers');

class User {
    constructor(data) {
        this.id = data.id || generateUUID();
        this.institution_id = data.institution_id;
        this.username = data.username;
        this.email = data.email;
        this.phone_number = data.phone_number;
        this.password_hash = data.password_hash;
        this.first_name = data.first_name;
        this.last_name = data.last_name;
        this.middle_name = data.middle_name;
        this.status = data.status || 'ACTIVE';
        this.last_login = data.last_login;
        this.password_changed_at = data.password_changed_at;
        this.failed_login_attempts = data.failed_login_attempts || 0;
        this.locked_until = data.locked_until;
        this.is_super_admin = data.is_super_admin || false;
        this.role_id = data.role_id;
        this.created_by = data.created_by;
        this.updated_by = data.updated_by;
        this.created_at = data.created_at;
        this.updated_at = data.updated_at;
    }

    // Hash password
    async hashPassword(password) {
        const saltRounds = parseInt(process.env.BCRYPT_ROUNDS) || 12;
        this.password_hash = await bcrypt.hash(password, saltRounds);
        this.password_changed_at = new Date();
    }

    // Verify password
    async verifyPassword(password) {
        return await bcrypt.compare(password, this.password_hash);
    }

    // Generate JWT token
    generateToken() {
        const payload = {
            id: this.id,
            username: this.username,
            email: this.email,
            institution_id: this.institution_id,
            role_id: this.role_id,
            is_super_admin: this.is_super_admin
        };

        return jwt.sign(payload, process.env.JWT_SECRET, {
            expiresIn: process.env.JWT_EXPIRES_IN || '24h'
        });
    }

    // Save user to database
    async save() {
        try {
            const query = `
                INSERT INTO users (
                    id, institution_id, username, email, phone_number, password_hash,
                    first_name, last_name, middle_name, status, password_changed_at,
                    is_super_admin, role_id, created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;

            const params = [
                this.id,
                this.institution_id,
                this.username,
                this.email,
                this.phone_number || null,
                this.password_hash,
                this.first_name,
                this.last_name,
                this.middle_name || null,
                this.status,
                this.password_changed_at || new Date(),
                this.is_super_admin,
                this.role_id || null,
                this.created_by || null
            ];

            await executeQuery(query, params);
            return this;
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                if (error.message.includes('username')) {
                    throw new Error('Username already exists');
                }
                if (error.message.includes('email')) {
                    throw new Error('Email already exists');
                }
            }
            throw error;
        }
    }

    // Update user
    async update(updateData) {
        try {
            const updateFields = [];
            const params = [];

            // Build dynamic update query
            Object.keys(updateData).forEach(key => {
                if (key !== 'id' && key !== 'password' && updateData[key] !== undefined) {
                    updateFields.push(`${key} = ?`);
                    params.push(updateData[key]);
                }
            });

            // Handle password update separately
            if (updateData.password) {
                await this.hashPassword(updateData.password);
                updateFields.push('password_hash = ?', 'password_changed_at = ?');
                params.push(this.password_hash, this.password_changed_at);
            }

            if (updateFields.length === 0) {
                throw new Error('No fields to update');
            }

            updateFields.push('updated_at = CURRENT_TIMESTAMP');
            params.push(this.id);

            const query = `
                UPDATE users 
                SET ${updateFields.join(', ')}
                WHERE id = ?
            `;

            const result = await executeQuery(query, params);
            
            if (result.affectedRows === 0) {
                throw new Error('User not found');
            }

            // Update current instance
            Object.assign(this, updateData);
            return this;
        } catch (error) {
            throw error;
        }
    }

    // Update login tracking
    async updateLoginTracking(success = true) {
        try {
            if (success) {
                const query = `
                    UPDATE users 
                    SET last_login = CURRENT_TIMESTAMP, 
                        failed_login_attempts = 0, 
                        locked_until = NULL 
                    WHERE id = ?
                `;
                await executeQuery(query, [this.id]);
                this.last_login = new Date();
                this.failed_login_attempts = 0;
                this.locked_until = null;
            } else {
                const newFailedAttempts = this.failed_login_attempts + 1;
                const maxAttempts = 5;
                const lockDuration = 30 * 60 * 1000; // 30 minutes
                
                let lockedUntil = null;
                if (newFailedAttempts >= maxAttempts) {
                    lockedUntil = new Date(Date.now() + lockDuration);
                }

                const query = `
                    UPDATE users 
                    SET failed_login_attempts = ?, locked_until = ?
                    WHERE id = ?
                `;
                await executeQuery(query, [newFailedAttempts, lockedUntil, this.id]);
                this.failed_login_attempts = newFailedAttempts;
                this.locked_until = lockedUntil;
            }
        } catch (error) {
            throw error;
        }
    }

    // Check if user is locked
    isLocked() {
        return this.locked_until && new Date() < new Date(this.locked_until);
    }

    // Static methods
    static async findById(id) {
        try {
            const query = `
                SELECT u.*, r.role_name, r.role_code, r.permissions, i.institution_name
                FROM users u
                LEFT JOIN roles r ON u.role_id = r.id
                LEFT JOIN institutions i ON u.institution_id = i.id
                WHERE u.id = ?
            `;
            const results = await executeQuery(query, [id]);
            
            if (results.length === 0) {
                return null;
            }

            const userData = results[0];
            const user = new User(userData);
            
            // Add role and institution info
            user.role = userData.role_name ? {
                id: userData.role_id,
                name: userData.role_name,
                code: userData.role_code,
                permissions: userData.permissions ? (() => {
                    try {
                        // Check if permissions is already an object
                        if (typeof userData.permissions === 'object') {
                            return userData.permissions;
                        }
                        // If it's a string, try to parse it
                        if (typeof userData.permissions === 'string') {
                            return JSON.parse(userData.permissions);
                        }
                        return {};
                    } catch (e) {
                        console.error('Error parsing role permissions:', e);
                        return {};
                    }
                })() : {}
            } : null;
            
            user.institution = userData.institution_name ? {
                id: userData.institution_id,
                name: userData.institution_name
            } : null;

            return user;
        } catch (error) {
            throw error;
        }
    }

    static async findByUsername(username) {
        try {
            const query = `
                SELECT u.*, r.role_name, r.role_code, r.permissions, i.institution_name, i.institution_type
                FROM users u
                LEFT JOIN roles r ON u.role_id = r.id
                LEFT JOIN institutions i ON u.institution_id = i.id
                WHERE u.username = ?
            `;
            const results = await executeQuery(query, [username]);
            
            if (results.length === 0) {
                return null;
            }

            const userData = results[0];
            const user = new User(userData);
            
            // Add role and institution info
            user.role = userData.role_name ? {
                id: userData.role_id,
                name: userData.role_name,
                code: userData.role_code,
                permissions: userData.permissions ? (() => {
                    try {
                        // If it's already an object, return it directly
                        if (typeof userData.permissions === 'object') {
                            return userData.permissions;
                        }
                        // If it's a string, try to parse it
                        if (typeof userData.permissions === 'string') {
                            return JSON.parse(userData.permissions);
                        }
                        return {};
                    } catch (e) {
                        console.error('Error parsing role permissions:', e);
                        return {};
                    }
                })() : {}
            } : null;
            
            user.institution = userData.institution_name ? {
                id: userData.institution_id,
                name: userData.institution_name,
                type: userData.institution_type
            } : null;

            return user;
        } catch (error) {
            throw error;
        }
    }

    static async findByEmail(email) {
        try {
            const query = `
                SELECT u.*, r.role_name, r.role_code, r.permissions, i.institution_name, i.institution_type
                FROM users u
                LEFT JOIN roles r ON u.role_id = r.id
                LEFT JOIN institutions i ON u.institution_id = i.id
                WHERE u.email = ?
            `;
            const results = await executeQuery(query, [email]);
            
            if (results.length === 0) {
                return null;
            }

            const userData = results[0];
            const user = new User(userData);
            
            // Add role and institution info
            user.role = userData.role_name ? {
                id: userData.role_id,
                name: userData.role_name,
                code: userData.role_code,
                permissions: userData.permissions ? (() => {
                    try {
                        // If it's already an object, return it directly
                        if (typeof userData.permissions === 'object') {
                            return userData.permissions;
                        }
                        // If it's a string, try to parse it
                        if (typeof userData.permissions === 'string') {
                            return JSON.parse(userData.permissions);
                        }
                        return {};
                    } catch (e) {
                        console.error('Error parsing role permissions:', e);
                        return {};
                    }
                })() : {}
            } : null;
            
            user.institution = userData.institution_name ? {
                id: userData.institution_id,
                name: userData.institution_name,
                type: userData.institution_type
            } : null;

            return user;
        } catch (error) {
            throw error;
        }
    }

    static async findAll(filters = {}, pagination = {}) {
        try {
            let query = `
                SELECT u.*, r.role_name, r.role_code, i.institution_name
                FROM users u
                LEFT JOIN roles r ON u.role_id = r.id
                LEFT JOIN institutions i ON u.institution_id = i.id
                WHERE 1=1
            `;
            const params = [];

            // Apply filters
            if (filters.institution_id) {
                query += ' AND u.institution_id = ?';
                params.push(filters.institution_id);
            }

            if (filters.status) {
                query += ' AND u.status = ?';
                params.push(filters.status);
            }

            if (filters.role_id) {
                query += ' AND u.role_id = ?';
                params.push(filters.role_id);
            }

            if (filters.search) {
                query += ' AND (u.first_name LIKE ? OR u.last_name LIKE ? OR u.username LIKE ? OR u.email LIKE ?)';
                const searchTerm = `%${filters.search}%`;
                params.push(searchTerm, searchTerm, searchTerm, searchTerm);
            }

            // Add ordering
            query += ' ORDER BY u.created_at DESC';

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
            
            return results.map(userData => {
                const user = new User(userData);
                
                // Add role and institution info
                user.role = userData.role_name ? {
                    id: userData.role_id,
                    name: userData.role_name,
                    code: userData.role_code
                } : null;
                
                user.institution = userData.institution_name ? {
                    id: userData.institution_id,
                    name: userData.institution_name
                } : null;

                return user;
            });
        } catch (error) {
            throw error;
        }
    }

    static async count(filters = {}) {
        try {
            let query = 'SELECT COUNT(*) as total FROM users WHERE 1=1';
            const params = [];

            // Apply same filters as findAll
            if (filters.institution_id) {
                query += ' AND institution_id = ?';
                params.push(filters.institution_id);
            }

            if (filters.status) {
                query += ' AND status = ?';
                params.push(filters.status);
            }

            if (filters.role_id) {
                query += ' AND role_id = ?';
                params.push(filters.role_id);
            }

            if (filters.search) {
                query += ' AND (first_name LIKE ? OR last_name LIKE ? OR username LIKE ? OR email LIKE ?)';
                const searchTerm = `%${filters.search}%`;
                params.push(searchTerm, searchTerm, searchTerm, searchTerm);
            }

            const results = await executeQuery(query, params);
            return results[0].total;
        } catch (error) {
            throw error;
        }
    }

    static async delete(id) {
        try {
            const query = 'DELETE FROM users WHERE id = ?';
            const result = await executeQuery(query, [id]);
            
            return result.affectedRows > 0;
        } catch (error) {
            throw error;
        }
    }

    // Instance methods
    toJSON() {
        const userData = {
            id: this.id,
            institution_id: this.institution_id,
            username: this.username,
            email: this.email,
            phone_number: this.phone_number,
            first_name: this.first_name,
            last_name: this.last_name,
            middle_name: this.middle_name,
            status: this.status,
            last_login: this.last_login,
            failed_login_attempts: this.failed_login_attempts,
            is_super_admin: this.is_super_admin,
            created_at: this.created_at,
            updated_at: this.updated_at
        };

        // Add role and institution if available
        if (this.role) {
            userData.role = this.role;
        }
        
        if (this.institution) {
            userData.institution = this.institution;
        }

        return userData;
    }
}

module.exports = User;
