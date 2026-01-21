const { executeQuery } = require('../config/database');
const { generateUUID } = require('../utils/helpers');

class Role {
    constructor(data) {
        this.id = data.id || generateUUID();
        this.institution_id = data.institution_id;
        this.role_name = data.role_name;
        this.role_code = data.role_code;
        this.description = data.description;
        this.permissions = data.permissions || {};
        this.is_system_role = data.is_system_role || false;
        this.created_by = data.created_by;
        this.updated_by = data.updated_by;
        this.created_at = data.created_at;
        this.updated_at = data.updated_at;
    }

    // Save role to database
    async save() {
        try {
            const query = `
                INSERT INTO roles (
                    id, institution_id, role_name, role_code, description,
                    permissions, is_system_role, created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `;

            const params = [
                this.id,
                this.institution_id,
                this.role_name,
                this.role_code,
                this.description || null,
                JSON.stringify(this.permissions),
                this.is_system_role,
                this.created_by || null
            ];

            await executeQuery(query, params);
            return this;
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                throw new Error('Role code already exists for this institution');
            }
            throw error;
        }
    }

    // Update role
    async update(updateData) {
        try {
            const updateFields = [];
            const params = [];

            // Build dynamic update query
            Object.keys(updateData).forEach(key => {
                if (key !== 'id' && updateData[key] !== undefined) {
                    updateFields.push(`${key} = ?`);
                    if (key === 'permissions') {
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
                UPDATE roles 
                SET ${updateFields.join(', ')}
                WHERE id = ?
            `;

            const result = await executeQuery(query, params);
            
            if (result.affectedRows === 0) {
                throw new Error('Role not found');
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
            const query = 'SELECT * FROM roles WHERE id = ?';
            const results = await executeQuery(query, [id]);
            
            if (results.length === 0) {
                return null;
            }

            const roleData = results[0];
            // Parse JSON fields safely
            if (roleData.permissions) {
                try {
                    if (typeof roleData.permissions === 'string') {
                        roleData.permissions = JSON.parse(roleData.permissions);
                    }
                } catch (e) {
                    console.error('Error parsing role permissions:', e);
                    roleData.permissions = {};
                }
            }

            return new Role(roleData);
        } catch (error) {
            throw error;
        }
    }

    static async findByInstitutionAndCode(institutionId, roleCode) {
        try {
            const query = 'SELECT * FROM roles WHERE institution_id = ? AND role_code = ?';
            const results = await executeQuery(query, [institutionId, roleCode]);
            
            if (results.length === 0) {
                return null;
            }

            const roleData = results[0];
            // Parse JSON fields safely
            if (roleData.permissions) {
                try {
                    if (typeof roleData.permissions === 'string') {
                        roleData.permissions = JSON.parse(roleData.permissions);
                    }
                } catch (e) {
                    console.error('Error parsing role permissions:', e);
                    roleData.permissions = {};
                }
            }

            return new Role(roleData);
        } catch (error) {
            throw error;
        }
    }

    static async findByInstitution(institutionId) {
        try {
            const query = 'SELECT * FROM roles WHERE institution_id = ? ORDER BY role_name';
            const results = await executeQuery(query, [institutionId]);
            
            return results.map(roleData => {
                // Parse JSON fields safely
                if (roleData.permissions) {
                    try {
                        if (typeof roleData.permissions === 'string') {
                            roleData.permissions = JSON.parse(roleData.permissions);
                        }
                    } catch (e) {
                        console.error('Error parsing role permissions:', e);
                        roleData.permissions = {};
                    }
                }
                return new Role(roleData);
            });
        } catch (error) {
            throw error;
        }
    }

    static async findAll(filters = {}) {
        try {
            let query = 'SELECT * FROM roles WHERE 1=1';
            const params = [];

            // Apply filters
            if (filters.institution_id) {
                query += ' AND institution_id = ?';
                params.push(filters.institution_id);
            }

            if (filters.is_system_role !== undefined) {
                query += ' AND is_system_role = ?';
                params.push(filters.is_system_role);
            }

            // Add ordering
            query += ' ORDER BY institution_id, role_name';

            const results = await executeQuery(query, params);
            
            return results.map(roleData => {
                // Parse JSON fields safely
                if (roleData.permissions) {
                    try {
                        if (typeof roleData.permissions === 'string') {
                            roleData.permissions = JSON.parse(roleData.permissions);
                        }
                    } catch (e) {
                        console.error('Error parsing role permissions:', e);
                        roleData.permissions = {};
                    }
                }
                return new Role(roleData);
            });
        } catch (error) {
            throw error;
        }
    }

    static async delete(id) {
        try {
            // Check if role is in use
            const userQuery = 'SELECT COUNT(*) as count FROM users WHERE role_id = ?';
            const userResults = await executeQuery(userQuery, [id]);
            
            if (userResults[0].count > 0) {
                throw new Error('Cannot delete role that is assigned to users');
            }

            const query = 'DELETE FROM roles WHERE id = ? AND is_system_role = 0';
            const result = await executeQuery(query, [id]);
            
            if (result.affectedRows === 0) {
                throw new Error('Role not found or is a system role');
            }
            
            return true;
        } catch (error) {
            throw error;
        }
    }

    // Create default admin role for institution
    static async createInstitutionAdminRole(institutionId, createdBy = null) {
        try {
            const adminRole = new Role({
                institution_id: institutionId,
                role_name: 'Institution Administrator',
                role_code: 'INSTITUTION_ADMIN',
                description: 'Full administrative access to institution',
                permissions: {
                    users: ['create', 'read', 'update', 'delete'],
                    employees: ['create', 'read', 'update', 'delete'],
                    departments: ['create', 'read', 'update', 'delete'],
                    positions: ['create', 'read', 'update', 'delete'],
                    payroll: ['create', 'read', 'update', 'delete'],
                    deductions: ['create', 'read', 'update', 'approve'],
                    reports: ['read', 'export'],
                    settings: ['read', 'update']
                },
                is_system_role: false,
                created_by: createdBy
            });

            await adminRole.save();
            return adminRole;
        } catch (error) {
            throw error;
        }
    }

    // Create default roles for different institution types
    static async createDefaultRoles(institutionId, institutionType, createdBy = null) {
        try {
            const roles = [];

            // Always create admin role
            const adminRole = await Role.createInstitutionAdminRole(institutionId, createdBy);
            roles.push(adminRole);

            // Create type-specific roles
            if (institutionType === 'EMPLOYER') {
                // HR Manager role
                const hrRole = new Role({
                    institution_id: institutionId,
                    role_name: 'HR Manager',
                    role_code: 'HR_MANAGER',
                    description: 'Human Resources management',
                    permissions: {
                        employees: ['create', 'read', 'update'],
                        departments: ['create', 'read', 'update'],
                        positions: ['create', 'read', 'update'],
                        payroll: ['read', 'update'],
                        reports: ['read']
                    },
                    created_by: createdBy
                });

                // Payroll Officer role
                const payrollRole = new Role({
                    institution_id: institutionId,
                    role_name: 'Payroll Officer',
                    role_code: 'PAYROLL_OFFICER',
                    description: 'Payroll processing and management',
                    permissions: {
                        employees: ['read'],
                        payroll: ['create', 'read', 'update'],
                        deductions: ['read', 'process'],
                        reports: ['read']
                    },
                    created_by: createdBy
                });

                await hrRole.save();
                await payrollRole.save();
                roles.push(hrRole, payrollRole);

            } else if (institutionType === 'SACCO' || institutionType === 'FINANCIAL_INSTITUTION') {
                // Operations Manager role
                const opsRole = new Role({
                    institution_id: institutionId,
                    role_name: 'Operations Manager',
                    role_code: 'OPERATIONS_MANAGER',
                    description: 'SACCO operations management',
                    permissions: {
                        members: ['create', 'read', 'update'],
                        deductions: ['create', 'read', 'update', 'approve'],
                        loans: ['create', 'read', 'update', 'approve'],
                        reports: ['read', 'export']
                    },
                    created_by: createdBy
                });

                // Customer Service role
                const csRole = new Role({
                    institution_id: institutionId,
                    role_name: 'Customer Service Representative',
                    role_code: 'CUSTOMER_SERVICE',
                    description: 'Customer service and support',
                    permissions: {
                        members: ['read', 'update'],
                        deductions: ['read'],
                        reports: ['read']
                    },
                    created_by: createdBy
                });

                await opsRole.save();
                await csRole.save();
                roles.push(opsRole, csRole);
            }

            return roles;
        } catch (error) {
            throw error;
        }
    }

    // Instance methods
    toJSON() {
        return {
            id: this.id,
            institution_id: this.institution_id,
            role_name: this.role_name,
            role_code: this.role_code,
            description: this.description,
            permissions: this.permissions,
            is_system_role: this.is_system_role,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
    }
}

module.exports = Role;
